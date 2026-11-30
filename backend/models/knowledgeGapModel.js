const mongoose=require("mongoose");

const knowledgeGapSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  type:{type:String,enum:["unanswered-question","unresolved-decision","pending-discussion"],required:true},
  topic:{type:String,required:true},
  originalQuestion:String,
  status:{type:String,enum:["open","resolved","dismissed"],default:"open"},
  suggestedFollowUp:String,
  sourceExcerpt:String,
  startMs:{type:Number,min:0,default:0},
  correctedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User"},
  correctedAt:Date,
  extractedBy:{type:String,enum:["ai","heuristic"],default:"heuristic"}
},{timestamps:true});

module.exports=mongoose.model("KnowledgeGap",knowledgeGapSchema);
