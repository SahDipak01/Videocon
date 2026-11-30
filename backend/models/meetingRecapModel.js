const mongoose=require("mongoose");

const meetingRecapSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  userId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  summary:{type:String,required:true},
  responsibilities:[{type:String}],
  decisions:[{type:String}],
  deadlines:[{type:String}],
  relevantExcerpts:[{text:String,startMs:Number,speakerName:String}],
  generatedBy:{type:String,enum:["ai","heuristic"],default:"heuristic"},
  lastGeneratedAt:{type:Date,default:Date.now}
},{timestamps:true});

module.exports=mongoose.model("MeetingRecap",meetingRecapSchema);
