require("dotenv").config();
const express = require("express");
const { createServer } = require("http");
const mongoose = require("mongoose");
const cors=require('cors');
const { connectToSocket }=require("./controllers/socketManager");
const userRouter=require("./routes/userRoutes");
const intelligenceRouter=require("./routes/intelligenceRoutes");

const app=express();
const server=createServer(app);
const io=connectToSocket(server);
app.set("io",io);

const PORT=process.env.PORT || 8000;
const MONGODB_URI=process.env.MONGODB_URI;
const allowedOrigins=(process.env.CORS_ORIGIN||"http://localhost:5173").split(",").map(origin=>origin.trim()).filter(Boolean);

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


app.get("/home",(req,res,next)=>{
  return res.json({"hello":"world"});
})

server.listen(PORT,()=>{
  console.log(`http://localhost:${PORT}`);
})