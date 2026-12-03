const mongoose=require("mongoose");

const meetingTranscriptSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  chunkId:{type:String,trim:true},
  fullText:{type:String,default:""},
  language:{type:String,default:"en"},
  status:{type:String,enum:["pending","processing","ready","failed"],default:"pending"},
  consentConfirmed:{type:Boolean,required:true,default:false},
  source:{type:String,enum:["audio","text","file"],default:"text"},
  retentionUntil:Date,
  error:String
},{timestamps:true});

meetingTranscriptSchema.index({meetingId:1,chunkId:1},{unique:true,sparse:true});

module.exports=mongoose.model("MeetingTranscript",meetingTranscriptSchema);
