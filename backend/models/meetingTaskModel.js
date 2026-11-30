const mongoose=require("mongoose");

const meetingTaskSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  title:{type:String,required:true},
  assigneeName:String,
  assigneeUserId:{type:mongoose.Schema.Types.ObjectId,ref:"User"},
  deadline:Date,
  priority:{type:String,enum:["low","medium","high","uncertain"],default:"medium"},
  project:String,
  status:{type:String,enum:["pending","in-progress","completed","overdue","rejected"],default:"pending"},
  needsConfirmation:{type:Boolean,default:false},
  sourceExcerpt:String,
  startMs:{type:Number,min:0,default:0},
  extractedBy:{type:String,enum:["ai","heuristic","host"],default:"heuristic"},
  approvedAt:Date,
  approvedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User"}
},{timestamps:true});

module.exports=mongoose.model("MeetingTask",meetingTaskSchema);
