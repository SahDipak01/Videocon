const User=require("../models/userModel");
const bcrypt=require("bcrypt");
const crypto=require("crypto");

const login= async(req,res)=>{
  const {username,password}=req.body;

  if(!username || !password){
    return res.status(400).json({message:"Enter the credentials"});
  }

  try{
    const user=await User.findOne({username});
    if(!user){
      return res.status(404).json({message:"User not found"});
    }

    const passwordMatches=await bcrypt.compare(password,user.password);
    if(passwordMatches){
      let token=crypto.randomBytes(20).toString("hex");
      user.token=token;
      await user.save();
      return res.status(200).json({message:"User logged in",token, name:user.name, username:user.username});
    }
    return res.status(401).json({message:"Invalid credentials"});
  } 
  catch(err){
    return res.status(500).json({message:"Something went wrong"});
  }
}

const register= async(req,res)=>{

  const {name,username,password}=req.body;

  if(!name || !username || !password){
    return res.status(400).json({message:"Name, username and password are required"});
  }

  try{
    const existingUser=await User.findOne({username});

    if(existingUser){
      return res.status(409).json({message:"User already exists"});
    }

    const hashedPassword=await bcrypt.hash(password,10);

    const newUser=new User({
      name:name,
      username:username,
      password:hashedPassword
    })

    await newUser.save();

    res.status(201).json({message:"User registered"});
  }
  catch(err){
    res.status(500).json({message:"Something went wrong"});
  }
}

module.exports={login,register};