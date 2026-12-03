const User = require("../models/userModel");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const googleGmail=require("../services/googleGmailService");

const isValidEmail = (value) => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const resolveUserEmail=(user)=>user?.email || user?.googleAuth?.email || (isValidEmail(user?.username) ? user.username.trim().toLowerCase() : "");

const login = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: "Enter the credentials" });
  }

  try {
    const user = await User.findOne({ username });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (passwordMatches) {
      let token = crypto.randomBytes(20).toString("hex");
      user.token = token;
      await user.save();
      return res.status(200).json({
        message:"User logged in",
        token,
        name:user.name,
        username:user.username,
        email:resolveUserEmail(user),
        googleConnected:googleGmail.userHasGoogleGmail(user),
        googleEmail:user.googleAuth?.email||""
      });
    }
    return res.status(401).json({ message: "Invalid credentials" });
  }
  catch (err) {
    return res.status(500).json({ message: "Something went wrong" });
  }
}

const register = async (req, res) => {

  const { name, username, password, email } = req.body;

  if (!name || !username || !password) {
    return res.status(400).json({ message: "Name, username and password are required" });
  }

  try {
    const existingUser = await User.findOne({ username });

    if (existingUser) {
      return res.status(409).json({ message: "User already exists" });
    }

    const normalizedEmail = isValidEmail(email)
      ? email.trim().toLowerCase()
      : (isValidEmail(username) ? username.trim().toLowerCase() : undefined);

    if (email && !isValidEmail(email)) {
      return res.status(400).json({ message: "Enter a valid email address" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      name: name,
      username: username,
      email: normalizedEmail,
      password: hashedPassword
    })

    await newUser.save();

    res.status(201).json({ message: "User registered", email: normalizedEmail || "" });
  }
  catch (err) {
    res.status(500).json({ message: "Something went wrong" });
  }
}

const updateEmail = async (req, res) => {
  const rawEmail = String(req.body?.email || "").trim().toLowerCase();
  if (!isValidEmail(rawEmail)) {
    return res.status(400).json({ message: "Enter a valid email address" });
  }
  req.user.email = rawEmail;
  await req.user.save();
  res.json({ email: req.user.email });
};

const sanitizeReturnHash=(value)=>{
  const cleaned=String(value||"dashboard").replace(/^#/,"").replace(/[^a-zA-Z0-9/_-]/g,"");
  return cleaned || "dashboard";
};

const getGoogleStatus=async(req,res)=>{
  res.json({
    configured:googleGmail.googleOAuthConfigured(),
    connected:googleGmail.userHasGoogleGmail(req.user),
    googleEmail:req.user.googleAuth?.email||"",
    accountEmail:resolveUserEmail(req.user),
    scope:req.user.googleAuth?.scope||""
  });
};

const getGoogleAuthUrl=async(req,res)=>{
  if(!googleGmail.googleOAuthConfigured()){
    return res.status(503).json({
      message:"Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, and TOKEN_ENCRYPTION_KEY in backend/.env.",
      code:"GOOGLE_OAUTH_NOT_CONFIGURED"
    });
  }
  const nonce=crypto.randomBytes(24).toString("hex");
  const returnHash=sanitizeReturnHash(req.query.returnHash);
  req.user.googleOAuthState={
    nonce,
    returnHash,
    expiresAt:new Date(Date.now()+10*60*1000)
  };
  await req.user.save();
  const state=`${req.user._id.toString()}.${nonce}`;
  const authUrl=googleGmail.buildGoogleAuthUrl({state});
  res.json({authUrl});
};

const handleGoogleCallback=async(req,res)=>{
  const {frontendUrl}=googleGmail.getGoogleConfig();
  const redirectWithStatus=(hash,statusParam)=>{
    const cleanHash=sanitizeReturnHash(hash);
    return res.redirect(`${frontendUrl}/?${statusParam}#${cleanHash}`);
  };

  if(req.query.error){
    return redirectWithStatus("dashboard",`google_error=${encodeURIComponent(String(req.query.error))}`);
  }

  const state=String(req.query.state||"");
  const code=String(req.query.code||"");
  const [userId,nonce]=state.split(".");
  if(!userId || !nonce || !code || !/^[0-9a-fA-F]{24}$/.test(userId)){
    return redirectWithStatus("dashboard","google_error=invalid_oauth_state");
  }

  try{
    const user=await User.findById(userId);
    const saved=user?.googleOAuthState;
    if(!user || !saved?.nonce || !saved?.expiresAt || new Date(saved.expiresAt).getTime()<Date.now()){
      return redirectWithStatus("dashboard","google_error=expired_oauth_state");
    }
    const left=Buffer.from(saved.nonce,"utf8");
    const right=Buffer.from(nonce,"utf8");
    if(left.length!==right.length || !crypto.timingSafeEqual(left,right)){
      return redirectWithStatus("dashboard","google_error=invalid_oauth_state");
    }

    const returnHash=saved.returnHash || "dashboard";
    user.googleOAuthState=undefined;

    const tokens=await googleGmail.exchangeCodeForTokens(code);
    const googleEmail=await googleGmail.fetchGoogleUserEmail(tokens.access_token);
    const previousRefresh=user.googleAuth?.encryptedRefreshToken || "";
    user.googleAuth={
      email:googleEmail,
      encryptedAccessToken:googleGmail.encryptSecret(tokens.access_token),
      encryptedRefreshToken:tokens.refresh_token ? googleGmail.encryptSecret(tokens.refresh_token) : previousRefresh,
      expiresAt:new Date(Date.now()+(Number(tokens.expires_in)||3600)*1000),
      scope:String(tokens.scope||googleGmail.GMAIL_SEND_SCOPE),
      connectedAt:new Date()
    };
    if(!user.email && googleEmail){
      user.email=googleEmail;
    }
    await user.save();
    return redirectWithStatus(returnHash,"google=connected");
  }catch(error){
    return redirectWithStatus("dashboard",`google_error=${encodeURIComponent(error.message||"oauth_failed")}`);
  }
};

const disconnectGoogle=async(req,res)=>{
  const existing=req.user.googleAuth;
  if(existing?.encryptedRefreshToken){
    try{
      await googleGmail.revokeGoogleToken(googleGmail.decryptSecret(existing.encryptedRefreshToken));
    }catch{}
  }else if(existing?.encryptedAccessToken){
    try{
      await googleGmail.revokeGoogleToken(googleGmail.decryptSecret(existing.encryptedAccessToken));
    }catch{}
  }
  req.user.googleAuth=undefined;
  req.user.googleOAuthState=undefined;
  await req.user.save();
  res.json({connected:false,googleEmail:""});
};

module.exports={login,register,updateEmail,getGoogleStatus,getGoogleAuthUrl,handleGoogleCallback,disconnectGoogle,resolveUserEmail,isValidEmail};