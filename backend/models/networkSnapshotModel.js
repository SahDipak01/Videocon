const mongoose=require("mongoose");

const networkSnapshotSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  userId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  rtt:Number,
  packetLoss:Number,
  jitter:Number,
  availableOutgoingBitrate:Number,
  framesPerSecond:Number,
  resolution:{width:Number,height:Number},
  quality:{type:String,enum:["excellent","good","poor"],default:"good"}
},{timestamps:true});

module.exports=mongoose.model("NetworkSnapshot",networkSnapshotSchema);
