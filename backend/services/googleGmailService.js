const crypto=require("crypto");

const GMAIL_SEND_SCOPE="https://www.googleapis.com/auth/gmail.send";
const GOOGLE_OAUTH_SCOPES=[GMAIL_SEND_SCOPE,"openid","email"];

const getGoogleConfig=()=>{
  const clientId=(process.env.GOOGLE_CLIENT_ID||"").trim();
  const clientSecret=(process.env.GOOGLE_CLIENT_SECRET||"").trim();
  const port=process.env.PORT||8000;
  const renderUrl=(process.env.RENDER_EXTERNAL_URL||"").trim().replace(/\/$/,"");
  const redirectUri=(process.env.GOOGLE_REDIRECT_URI||`${renderUrl||`http://localhost:${port}`}/api/user/google/callback`).trim();
  const frontendUrl=(process.env.FRONTEND_URL||renderUrl||(process.env.CORS_ORIGIN||"http://localhost:5173").split(",")[0]).trim().replace(/\/$/,"");
  return {clientId,clientSecret,redirectUri,frontendUrl};
};

const getEncryptionKey=()=>{
  const secret=(process.env.TOKEN_ENCRYPTION_KEY||"").trim();
  if(!secret){
    const error=new Error("TOKEN_ENCRYPTION_KEY is not configured in backend/.env");
    error.code="GOOGLE_TOKEN_KEY_MISSING";
    throw error;
  }
  return crypto.createHash("sha256").update(secret).digest();
};

const googleOAuthConfigured=()=>{
  const {clientId,clientSecret,redirectUri}=getGoogleConfig();
  return Boolean(clientId && clientSecret && redirectUri && (process.env.TOKEN_ENCRYPTION_KEY||"").trim());
};

const encryptSecret=(plainText)=>{
  if(!plainText) return "";
  const key=getEncryptionKey();
  const iv=crypto.randomBytes(12);
  const cipher=crypto.createCipheriv("aes-256-gcm",key,iv);
  const encrypted=Buffer.concat([cipher.update(String(plainText),"utf8"),cipher.final()]);
  const tag=cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
};

const decryptSecret=(payload)=>{
  if(!payload) return "";
  const parts=String(payload).split(".");
  if(parts.length!==3) throw new Error("Stored token format is invalid");
  const key=getEncryptionKey();
  const [ivB64,tagB64,dataB64]=parts;
  const decipher=crypto.createDecipheriv("aes-256-gcm",key,Buffer.from(ivB64,"base64url"));
  decipher.setAuthTag(Buffer.from(tagB64,"base64url"));
  const decrypted=Buffer.concat([decipher.update(Buffer.from(dataB64,"base64url")),decipher.final()]);
  return decrypted.toString("utf8");
};

const buildGoogleAuthUrl=({state})=>{
  const {clientId,redirectUri}=getGoogleConfig();
  if(!clientId || !redirectUri){
    const error=new Error("Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, and TOKEN_ENCRYPTION_KEY in backend/.env.");
    error.code="GOOGLE_OAUTH_NOT_CONFIGURED";
    throw error;
  }
  const params=new URLSearchParams({
    client_id:clientId,
    redirect_uri:redirectUri,
    response_type:"code",
    scope:GOOGLE_OAUTH_SCOPES.join(" "),
    access_type:"offline",
    include_granted_scopes:"true",
    prompt:"consent",
    state
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
};

const exchangeCodeForTokens=async(code)=>{
  const {clientId,clientSecret,redirectUri}=getGoogleConfig();
  const body=new URLSearchParams({
    code,
    client_id:clientId,
    client_secret:clientSecret,
    redirect_uri:redirectUri,
    grant_type:"authorization_code"
  });
  const response=await fetch("https://oauth2.googleapis.com/token",{
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:body.toString()
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    throw new Error(data.error_description||data.error||`Google token exchange failed (${response.status})`);
  }
  return data;
};

const fetchGoogleUserEmail=async(accessToken)=>{
  const response=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{
    headers:{Authorization:`Bearer ${accessToken}`}
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    throw new Error(data.error_description||data.error||`Could not fetch Google account email (${response.status})`);
  }
  return String(data.email||"").trim().toLowerCase();
};

const refreshGoogleAccessToken=async(refreshToken)=>{
  const {clientId,clientSecret}=getGoogleConfig();
  const body=new URLSearchParams({
    refresh_token:refreshToken,
    client_id:clientId,
    client_secret:clientSecret,
    grant_type:"refresh_token"
  });
  const response=await fetch("https://oauth2.googleapis.com/token",{
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:body.toString()
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    const error=new Error(data.error_description||data.error||`Google token refresh failed (${response.status})`);
    error.code="GOOGLE_TOKEN_REFRESH_FAILED";
    throw error;
  }
  return data;
};

const revokeGoogleToken=async(token)=>{
  if(!token) return;
  try{
    await fetch("https://oauth2.googleapis.com/revoke",{
      method:"POST",
      headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({token}).toString()
    });
  }catch{
    // Best-effort revocation; local tokens are still cleared.
  }
};

const cleanHeader=(value)=>String(value||"").replace(/[\r\n]+/g," ").trim();

const encodeSubject=(subject)=>`=?UTF-8?B?${Buffer.from(cleanHeader(subject),"utf8").toString("base64")}?=`;

const buildMimeMessage=({from,to,subject,text,html})=>{
  const boundary=`convo_${crypto.randomBytes(12).toString("hex")}`;
  const lines=[
    ...(from ? [`From: ${cleanHeader(from)}`] : []),
    `To: ${cleanHeader(to)}`,
    `Subject: ${encodeSubject(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(String(text||""),"utf8").toString("base64"),
    "",
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(String(html||""),"utf8").toString("base64"),
    "",
    `--${boundary}--`
  ];
  return Buffer.from(lines.join("\r\n"),"utf8").toString("base64url");
};

const userHasGoogleGmail=(user)=>Boolean(user?.googleAuth?.encryptedRefreshToken || user?.googleAuth?.encryptedAccessToken);

const getValidAccessToken=async(user,forceRefresh=false)=>{
  if(!userHasGoogleGmail(user)){
    const error=new Error("Google account is not connected");
    error.code="GOOGLE_NOT_CONNECTED";
    throw error;
  }
  const expiresAtMs=user.googleAuth.expiresAt ? new Date(user.googleAuth.expiresAt).getTime() : 0;
  const needsRefresh=forceRefresh || !user.googleAuth.encryptedAccessToken || (expiresAtMs && expiresAtMs - Date.now() < 60000);
  if(!needsRefresh){
    return decryptSecret(user.googleAuth.encryptedAccessToken);
  }
  if(!user.googleAuth.encryptedRefreshToken){
    const error=new Error("Google authorization expired. Please reconnect your Google account.");
    error.code="GOOGLE_REAUTH_REQUIRED";
    throw error;
  }
  const refreshToken=decryptSecret(user.googleAuth.encryptedRefreshToken);
  const refreshed=await refreshGoogleAccessToken(refreshToken);
  user.googleAuth.encryptedAccessToken=encryptSecret(refreshed.access_token);
  user.googleAuth.expiresAt=new Date(Date.now()+(Number(refreshed.expires_in)||3600)*1000);
  if(refreshed.refresh_token){
    user.googleAuth.encryptedRefreshToken=encryptSecret(refreshed.refresh_token);
  }
  await user.save();
  return refreshed.access_token;
};

const sendViaGmailApi=async({user,to,subject,text,html})=>{
  const raw=buildMimeMessage({
    from:user?.googleAuth?.email || undefined,
    to,
    subject,
    text,
    html
  });
  let accessToken=await getValidAccessToken(user,false);
  let response=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{
    method:"POST",
    headers:{
      Authorization:`Bearer ${accessToken}`,
      "Content-Type":"application/json"
    },
    body:JSON.stringify({raw})
  });
  if(response.status===401 && user?.googleAuth?.encryptedRefreshToken){
    accessToken=await getValidAccessToken(user,true);
    response=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{
      method:"POST",
      headers:{
        Authorization:`Bearer ${accessToken}`,
        "Content-Type":"application/json"
      },
      body:JSON.stringify({raw})
    });
  }
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    const detail=data.error?.message || `Gmail API returned ${response.status}`;
    const error=new Error(detail);
    error.code=response.status===401||response.status===403 ? "GOOGLE_REAUTH_REQUIRED" : "GMAIL_SEND_FAILED";
    throw error;
  }
  return {messageId:data.id,threadId:data.threadId,provider:"gmail-api",from:user?.googleAuth?.email||""};
};

module.exports={
  GMAIL_SEND_SCOPE,
  GOOGLE_OAUTH_SCOPES,
  getGoogleConfig,
  googleOAuthConfigured,
  encryptSecret,
  decryptSecret,
  buildGoogleAuthUrl,
  exchangeCodeForTokens,
  fetchGoogleUserEmail,
  refreshGoogleAccessToken,
  revokeGoogleToken,
  buildMimeMessage,
  userHasGoogleGmail,
  sendViaGmailApi
};

