const User=require("../models/userModel");

const requireAuth=async(req,res,next)=>{
  try{
    const authorization=req.headers.authorization || "";
    const token=authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : req.headers["x-auth-token"];
    if(!token){
      return res.status(401).json({message:"Authentication required"});
    }
    const user=await User.findOne({token});
    if(!user){
      return res.status(401).json({message:"Invalid or expired session"});
    }
    req.user=user;
    next();
  }catch(error){
    return res.status(500).json({message:"Authentication could not be verified"});
  }
};

module.exports={requireAuth};
