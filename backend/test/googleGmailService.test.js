const test=require("node:test");
const assert=require("node:assert/strict");
const {
  GMAIL_SEND_SCOPE,
  encryptSecret,
  decryptSecret,
  buildGoogleAuthUrl,
  buildMimeMessage,
  sendViaGmailApi,
  googleOAuthConfigured
}=require("../services/googleGmailService");

const withGoogleEnv=async(run)=>{
  const keys=["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","GOOGLE_REDIRECT_URI","TOKEN_ENCRYPTION_KEY","FRONTEND_URL"];
  const prev=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  process.env.GOOGLE_CLIENT_ID="test-client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET="test-client-secret";
  process.env.GOOGLE_REDIRECT_URI="http://localhost:8000/api/user/google/callback";
  process.env.TOKEN_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  process.env.FRONTEND_URL="http://localhost:5173";
  try{
    return await run();
  }finally{
    for(const k of keys){
      if(prev[k]===undefined) delete process.env[k];
      else process.env[k]=prev[k];
    }
  }
};

test("encryptSecret and decryptSecret round-trip tokens and detect tampering",async()=>{
  await withGoogleEnv(()=>{
    assert.equal(googleOAuthConfigured(),true);
    const cipher=encryptSecret("1//refresh-secret-token");
    assert.notEqual(cipher,"1//refresh-secret-token");
    assert.equal(decryptSecret(cipher),"1//refresh-secret-token");

    const parts=cipher.split(".");
    const tampered=`${parts[0]}.${parts[1]}.${parts[2].slice(0,-2)}AA`;
    assert.throws(()=>decryptSecret(tampered));
  });

  const savedKey=process.env.TOKEN_ENCRYPTION_KEY;
  delete process.env.TOKEN_ENCRYPTION_KEY;
  try{
    assert.throws(()=>encryptSecret("token"),{code:"GOOGLE_TOKEN_KEY_MISSING"});
  }finally{
    if(savedKey!==undefined) process.env.TOKEN_ENCRYPTION_KEY=savedKey;
  }
});

test("buildGoogleAuthUrl includes gmail.send scope, offline access, and state",async()=>{
  await withGoogleEnv(()=>{
    const url=new URL(buildGoogleAuthUrl({state:"user123.nonce456"}));
    assert.equal(url.origin,"https://accounts.google.com");
    assert.equal(url.searchParams.get("client_id"),"test-client-id.apps.googleusercontent.com");
    assert.equal(url.searchParams.get("redirect_uri"),"http://localhost:8000/api/user/google/callback");
    assert.equal(url.searchParams.get("access_type"),"offline");
    assert.equal(url.searchParams.get("state"),"user123.nonce456");
    assert.ok(url.searchParams.get("scope").includes(GMAIL_SEND_SCOPE));
  });
});

test("buildMimeMessage produces base64url RFC2822 payload",()=>{
  const raw=buildMimeMessage({
    from:"maya@example.com",
    to:"maya@example.com, noah@example.com",
    subject:"Meeting Recap: Sync",
    text:"Plain summary",
    html:"<p>HTML summary</p>"
  });
  const decoded=Buffer.from(raw,"base64url").toString("utf8");
  assert.match(decoded,/From: maya@example\.com/);
  assert.match(decoded,/To: maya@example\.com, noah@example\.com/);
  assert.match(decoded,/Content-Type: multipart\/alternative/);
  assert.match(decoded,new RegExp(Buffer.from("Plain summary").toString("base64")));
});

test("sendViaGmailApi refreshes expired access token and sends via Gmail API",async()=>{
  const previousFetch=global.fetch;
  const calls=[];
  global.fetch=async(url,options={})=>{
    calls.push({url:String(url),options});
    if(String(url)==="https://oauth2.googleapis.com/token"){
      return Response.json({access_token:"fresh-access-token",expires_in:3600});
    }
    if(String(url)==="https://gmail.googleapis.com/gmail/v1/users/me/messages/send"){
      return Response.json({id:"gmail-msg-1",threadId:"thread-1"});
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try{
    await withGoogleEnv(async()=>{
      let savedCount=0;
      const user={
        googleAuth:{
          email:"maya@gmail.com",
          encryptedAccessToken:encryptSecret("expired-access-token"),
          encryptedRefreshToken:encryptSecret("refresh-token-123"),
          expiresAt:new Date(Date.now()-10000)
        },
        async save(){ savedCount++; }
      };
      const result=await sendViaGmailApi({
        user,
        to:"maya@gmail.com, noah@example.com",
        subject:"Recap",
        text:"Summary text",
        html:"<p>Summary text</p>"
      });
      assert.equal(result.messageId,"gmail-msg-1");
      assert.equal(result.provider,"gmail-api");
      assert.equal(savedCount,1);
      assert.equal(decryptSecret(user.googleAuth.encryptedAccessToken),"fresh-access-token");
      assert.equal(calls.length,2);
      assert.equal(calls[1].options.headers.Authorization,"Bearer fresh-access-token");
    });
  }finally{
    global.fetch=previousFetch;
  }
});

