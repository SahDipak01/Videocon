require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const { createServer } = require("http");
const mongoose = require("mongoose");
const cors=require('cors');
const { connectToSocket }=require("./controllers/socketManager");
const { getAllowedOrigins }=require("./utils/origins");
const userRouter=require("./routes/userRoutes");
const intelligenceRouter=require("./routes/intelligenceRoutes");

const app=express();
const server=createServer(app);
const io=connectToSocket(server);
app.set("io",io);

const PORT=process.env.PORT || 8000;
const MONGODB_URI=process.env.MONGODB_URI;
const allowedOrigins=getAllowedOrigins();

app.use(cors({origin:allowedOrigins}));
app.use(express.json({limit:"40kb"}));
app.use(express.urlencoded({limit:"40kb",extended:true}));

app.use("/api/user",userRouter);
app.use("/api/intelligence",intelligenceRouter);
 

if(!MONGODB_URI){
  console.error("MONGODB_URI is not configured");
  process.exit(1);
}

mongoose.connect(MONGODB_URI)
  .then(() => console.log("MongoDB connected successfully"))
  .catch((err) => {
    console.error("MongoDB connection error:", err.message);
    process.exit(1);
  });


app.get("/health",(req,res)=>{
  return res.status(200).json({status:"ok"});
});

app.get("/home",(req,res,next)=>{
  return res.json({"hello":"world"});
})

const frontendDistPath=path.join(__dirname,"../frontend/dist");
const frontendIndexPath=path.join(frontendDistPath,"index.html");
if(fs.existsSync(frontendIndexPath)){
  app.use(express.static(frontendDistPath));
  app.use((req,res,next)=>{
    if(req.method!=="GET"||req.path.startsWith("/api/")||req.path.startsWith("/socket.io/")){
      return next();
    }
    return res.sendFile(frontendIndexPath);
  });
}

server.listen(PORT,()=>{
  console.log(`http://localhost:${PORT}`);
})