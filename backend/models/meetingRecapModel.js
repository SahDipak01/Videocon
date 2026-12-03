const mongoose=require("mongoose");

const meetingRecapSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  userId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  summary:{type:String,required:true},
  documentedSummary:{type:String,default:""},
  responsibilities:[{type:String}],
  tasks:[{
    title:String,
    assigneeName:String,
    deadline:Date,
    priority:String,
    status:String,
    needsConfirmation:Boolean
  }],
  decisions:[{type:String}],
  deadlines:[{type:String}],
  knowledgeGaps:[{
    type:{type:String},
    topic:String,
    originalQuestion:String,
    status:String,
    suggestedFollowUp:String,
    sourceExcerpt:String
  }],
  unansweredQuestions:[{
    question:String,
    topic:String,
    status:String,
    suggestedFollowUp:String,
    sourceExcerpt:String
  }],
  relevantExcerpts:[{text:String,startMs:Number,speakerName:String}],
  generatedBy:{type:String,enum:["ai","heuristic"],default:"heuristic"},
  lastGeneratedAt:{type:Date,default:Date.now},
  lastEmailedAt:Date,
  lastEmailedTo:String
},{timestamps:true});

module.exports=mongoose.model("MeetingRecap",meetingRecapSchema);
