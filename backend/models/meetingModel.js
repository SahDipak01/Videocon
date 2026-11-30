const mongoose=require("mongoose");

const meetingSchema=new mongoose.Schema({
  userId:{
    type:String
  },
  title:{
    type:String,
    default:"Untitled meeting"
  },
  hostUserId:{
    type:mongoose.Schema.Types.ObjectId,
    ref:"User"
  },
  participants:[{
    userId:{type:mongoose.Schema.Types.ObjectId,ref:"User"},
    username:String,
    displayName:String,
    hourlyRate:{type:Number,min:0,default:0},
    joinedAt:Date,
    leftAt:Date,
    recordingConsent:{type:Boolean,default:false},
    recordingConsentAt:Date,
    attendanceMs:{type:Number,min:0,default:0}
  }],
  allowedUserIds:[{type:mongoose.Schema.Types.ObjectId,ref:"User"}],
  startedAt:{type:Date,default:Date.now},
  endedAt:Date,
  durationMs:{type:Number,min:0,default:0},
  recordingConsent:{type:Boolean,default:false},
  preferredLanguage:{type:String,default:"en"},
  meetingCode:{
    type:String,
    required:true
  },
  date:{
    type:Date,
    default:Date.now,
    required:true
  }
})

module.exports=mongoose.model("Meeting",meetingSchema);