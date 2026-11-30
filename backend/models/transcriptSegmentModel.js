const mongoose=require("mongoose");

const transcriptSegmentSchema=new mongoose.Schema({
  meetingId:{type:mongoose.Schema.Types.ObjectId,ref:"Meeting",required:true,index:true},
  transcriptId:{type:mongoose.Schema.Types.ObjectId,ref:"MeetingTranscript",required:true,index:true},
  speakerUserId:{type:mongoose.Schema.Types.ObjectId,ref:"User"},
  speakerName:{type:String,required:true},
  text:{type:String,required:true},
  translatedText:{type:Map,of:String,default:{}},
  originalLanguage:{type:String,default:"en"},
  startMs:{type:Number,min:0,default:0},
  endMs:{type:Number,min:0,default:0},
  embedding:[{type:Number}],
  timestamp:{type:Date,default:Date.now}
},{timestamps:true});

module.exports=mongoose.model("TranscriptSegment",transcriptSegmentSchema);
