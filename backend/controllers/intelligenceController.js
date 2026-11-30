const crypto=require("crypto");
const Meeting=require("../models/meetingModel");
const MeetingTranscript=require("../models/meetingTranscriptModel");
const TranscriptSegment=require("../models/transcriptSegmentModel");
const MeetingTask=require("../models/meetingTaskModel");
const KnowledgeGap=require("../models/knowledgeGapModel");
const MeetingRecap=require("../models/meetingRecapModel");
const NetworkSnapshot=require("../models/networkSnapshotModel");
const transcriptionService=require("../services/transcriptionService");
const meetingMemory=require("../services/meetingMemoryService");
const intelligence=require("../services/meetingIntelligenceService");
const {getRecordingConsentStatus,refreshRecordingConsent,broadcastRecordingConsent}=require("../services/meetingConsentService");
const {chatCompletion,aiAvailable}=require("../services/aiProviderService");

const canAccess=(meeting,user)=>meeting.hostUserId?.toString()===user._id.toString() || meeting.allowedUserIds?.some(id=>id.toString()===user._id.toString());

const getAuthorizedMeeting=async(meetingId,user)=>{
  const meeting=await Meeting.findById(meetingId);
  if(!meeting) return {status:404,message:"Meeting not found"};
  if(!canAccess(meeting,user)) return {status:403,message:"You do not have access to this meeting"};
  return {meeting};
};

const sendError=(res,error,status=500)=>res.status(status).json({message:error.message||"Something went wrong",code:error.code});

const listMeetings=async(req,res)=>{
  try{
    const meetings=await Meeting.find({allowedUserIds:req.user._id}).sort({startedAt:-1}).limit(50);
    res.json(meetings);
  }catch(error){sendError(res,error)}
};

const createMeeting=async(req,res)=>{
  try{
    const title=String(req.body.title||"Untitled meeting").trim().slice(0,120);
    const meeting=await Meeting.create({
      meetingCode:req.body.meetingCode||crypto.randomBytes(4).toString("hex").toUpperCase(),
      title,
      hostUserId:req.user._id,
      allowedUserIds:[req.user._id],
      userId:req.user._id.toString(),
      preferredLanguage:req.body.preferredLanguage||"en",
      participants:[{userId:req.user._id,username:req.user.username,displayName:req.user.name||req.user.username,joinedAt:new Date(),hourlyRate:Number(req.body.hourlyRate)||0,recordingConsent:false}]
    });
    res.status(201).json(meeting);
  }catch(error){sendError(res,error)}
};

const getMeeting=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  res.json(authorized.meeting);
};

const joinMeeting=async(req,res)=>{
  let meeting=null;
  if(/^[0-9a-fA-F]{24}$/.test(req.params.meetingId)){
    meeting=await Meeting.findById(req.params.meetingId);
  }
  if(!meeting){
    meeting=await Meeting.findOne({meetingCode:new RegExp(`^${req.params.meetingId.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}$`,"i")});
  }
  if(!meeting) return res.status(404).json({message:"Meeting not found"});
  if(meeting.endedAt) return res.status(409).json({message:"This meeting has ended"});
  if(!meeting.allowedUserIds.some(id=>id.toString()===req.user._id.toString())){
    meeting.allowedUserIds.push(req.user._id);
  }
  const existing=meeting.participants.find(participant=>participant.userId?.toString()===req.user._id.toString());
  if(existing && !existing.leftAt) return res.json(meeting);
  meeting.participants.push({userId:req.user._id,username:req.user.username,displayName:req.user.name||req.user.username,joinedAt:new Date(),hourlyRate:Number(req.body.hourlyRate)||0,recordingConsent:false});
  refreshRecordingConsent(meeting);
  await meeting.save();
  broadcastRecordingConsent(req.app.get("io"),meeting);
  res.json(meeting);
};

const endMeeting=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const meeting=authorized.meeting;
  if(meeting.hostUserId?.toString()!==req.user._id.toString()) return res.status(403).json({message:"Only the host can end this meeting"});
  meeting.endedAt=new Date();
  meeting.durationMs=Math.max(0,meeting.endedAt.getTime()-meeting.startedAt.getTime());
  for(const participant of meeting.participants){
    if(!participant.leftAt) participant.leftAt=meeting.endedAt;
    const joined=participant.joinedAt||meeting.startedAt;
    const left=participant.leftAt||meeting.endedAt;
    participant.attendanceMs=Math.max(0,left.getTime()-joined.getTime());
  }
  refreshRecordingConsent(meeting);
  await meeting.save();
  const io=req.app.get("io");
  broadcastRecordingConsent(io,meeting);
  io?.to(meeting.meetingCode).emit("meeting-ended");
  res.json(meeting);
};

const setRecordingConsent=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  if(typeof req.body.consent!=="boolean") return res.status(400).json({message:"consent must be a boolean"});
  const meeting=authorized.meeting;
  if(meeting.endedAt) return res.status(409).json({message:"This meeting has ended"});
  const participant=meeting.participants.find(item=>item.userId?.toString()===req.user._id.toString()&&!item.leftAt);
  if(!participant) return res.status(403).json({message:"Join the meeting before setting recording consent"});
  participant.recordingConsent=req.body.consent;
  participant.recordingConsentAt=new Date();
  const consentStatus=refreshRecordingConsent(meeting);
  await meeting.save();
  broadcastRecordingConsent(req.app.get("io"),meeting);
  res.json(consentStatus);
};

const getRecordingConsent=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const status=getRecordingConsentStatus(authorized.meeting);
  const participant=authorized.meeting.participants.find(item=>item.userId?.toString()===req.user._id.toString()&&!item.leftAt);
  res.json({...status,currentUserConsented:Boolean(participant?.recordingConsent)});
};

const submitTranscript=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const meeting=authorized.meeting;
  const {text,segments,language="en",consent=false}=req.body;
  const participant=meeting.participants.find(item=>item.userId?.toString()===req.user._id.toString()&&!item.leftAt);
  if(!participant?.recordingConsent||!meeting.recordingConsent) return res.status(403).json({message:"All active participants must consent before a transcript is stored"});
  if(!consent) return res.status(400).json({message:"Confirm participant consent before storing a transcript"});
  if(!text && (!Array.isArray(segments)||!segments.length)) return res.status(400).json({message:"Provide transcript text or transcript segments"});
  const transcript=await MeetingTranscript.create({meetingId:meeting._id,fullText:text||segments.map(segment=>segment.text).join("\n"),language,consentConfirmed:true,status:"ready",source:"text"});
  const normalized=segments?.length?transcriptionService.normalizeSegments({segments,language}):[{speakerName:req.user.name||req.user.username,text:String(text),originalLanguage:language,startMs:0,endMs:0}];
  const created=await intelligence.createSegments({meetingId:meeting._id,transcriptId:transcript._id,segments:normalized});
  res.status(201).json({transcript,segments:created});
};

const transcribeAudio=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const meeting=authorized.meeting;
  if(meeting.endedAt) return res.status(409).json({message:"This meeting has ended"});
  const participant=meeting.participants.find(item=>item.userId?.toString()===req.user._id.toString()&&!item.leftAt);
  if(!participant?.recordingConsent||!meeting.recordingConsent) return res.status(403).json({message:"All active participants must consent before audio is transcribed"});
  const audioBuffer=Buffer.isBuffer(req.body)?req.body:
    (typeof req.body?.audioBase64==="string"?Buffer.from(req.body.audioBase64,"base64"):null);
  if(!audioBuffer?.length) return res.status(400).json({message:"Provide an audio chunk"});
  try{
    const speakerName=participant.displayName||participant.username||"Participant";
    const language=String(req.query.language||"auto");
    const startMs=Math.max(0,Number(req.get("x-chunk-start-ms"))||0);
    const chunkEndMs=Math.max(startMs+1,Number(req.get("x-chunk-end-ms"))||startMs+15000);
    const normalized=await transcriptionService.transcribeAudio({
      audioBuffer,
      mimeType:(req.get("content-type")||"audio/webm").split(";")[0],
      language,
      speakerName
    });
    if(!normalized.length) return res.json({segments:[],message:"No speech was detected in this audio chunk"});
    const currentMeeting=await Meeting.findById(meeting._id);
    const currentParticipant=currentMeeting?.participants.find(item=>item.userId?.toString()===req.user._id.toString()&&!item.leftAt);
    if(!currentMeeting?.recordingConsent||!currentParticipant?.recordingConsent||currentMeeting.endedAt){
      return res.status(403).json({message:"Recording consent is no longer active; this audio chunk was discarded"});
    }
    const timestamped=normalized.map(segment=>{
      const segmentStartMs=Math.max(0,Number(segment.startMs)||0);
      const segmentEndMs=Number(segment.endMs)>segmentStartMs?Number(segment.endMs):chunkEndMs-startMs;
      return {...segment,startMs:startMs+segmentStartMs,endMs:startMs+segmentEndMs};
    });
    const transcript=await MeetingTranscript.create({meetingId:meeting._id,fullText:timestamped.map(segment=>segment.text).join("\n"),language,consentConfirmed:true,status:"ready",source:"audio"});
    const created=await intelligence.createSegments({meetingId:meeting._id,transcriptId:transcript._id,segments:timestamped});
    res.status(201).json({transcript,segments:created});
  }catch(error){sendError(res,error,error.code?.includes("NOT_CONFIGURED")?503:500)}
};

const getIceServers=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const iceServers=[{urls:["stun:stun.l.google.com:19302"]}];
  if(process.env.TURN_URL&&process.env.TURN_USERNAME&&process.env.TURN_CREDENTIAL){
    iceServers.push({
      urls:process.env.TURN_URL.split(",").map(url=>url.trim()).filter(Boolean),
      username:process.env.TURN_USERNAME,
      credential:process.env.TURN_CREDENTIAL
    });
  }
  res.json({iceServers});
};

const searchMemory=async(req,res)=>{
  try{
    const meetingIds=(await Meeting.find({allowedUserIds:req.user._id}).select("_id").lean()).map(meeting=>meeting._id);
    const excerpts=await meetingMemory.searchMeetingMemory({meetingIds,query:String(req.body.query||""),limit:Number(req.body.limit)||8});
    res.json({excerpts});
  }catch(error){sendError(res,error)}
};

const askMemory=async(req,res)=>{
  try{
    if(!req.body.query?.trim()) return res.status(400).json({message:"A question is required"});
    const meetingIds=(await Meeting.find({allowedUserIds:req.user._id}).select("_id").lean()).map(meeting=>meeting._id);
    const response=await meetingMemory.answerMeetingQuestion({meetingIds,query:req.body.query});
    res.json(response);
  }catch(error){sendError(res,error)}
};

const analyzeMeeting=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const meeting=authorized.meeting;
  if(meeting.hostUserId?.toString()!==req.user._id.toString()) return res.status(403).json({message:"Only the host can approve extracted meeting actions"});
  const transcript=await MeetingTranscript.findOne({meetingId:meeting._id}).sort({createdAt:-1});
  const segments=await TranscriptSegment.find({meetingId:meeting._id}).sort({startMs:1});
  const analysis=await intelligence.analyzeTranscript({meetingId:meeting._id,transcriptId:transcript?._id,segments});
  const tasks=[];
  for(const item of analysis.tasks||[]){
    tasks.push(await MeetingTask.create({meetingId:meeting._id,title:item.title||item.task||"Untitled task",assigneeName:item.assigneeName||"",deadline:item.deadline?new Date(item.deadline):undefined,priority:["low","medium","high"].includes(item.priority)?item.priority:"uncertain",project:item.project||"",status:"pending",needsConfirmation:Boolean(item.needsConfirmation),sourceExcerpt:item.sourceExcerpt||"",extractedBy:analysis.extractedBy}));
  }
  const gaps=[];
  for(const item of analysis.gaps||[]){
    gaps.push(await KnowledgeGap.create({meetingId:meeting._id,type:item.type||"pending-discussion",topic:item.topic||item.originalQuestion||"Discussion point",originalQuestion:item.originalQuestion||"",status:"open",suggestedFollowUp:item.suggestedFollowUp||"",sourceExcerpt:item.sourceExcerpt||"",extractedBy:analysis.extractedBy}));
  }
  res.json({tasks,gaps,decisions:analysis.decisions||[],extractedBy:analysis.extractedBy,providerConfigured:aiAvailable()});
};

const getTasks=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  res.json(await MeetingTask.find({meetingId:req.params.meetingId}).sort({createdAt:-1}));
};

const updateTask=async(req,res)=>{
  const task=await MeetingTask.findById(req.params.taskId);
  if(!task) return res.status(404).json({message:"Task not found"});
  const meeting=await Meeting.findById(task.meetingId);
  if(!meeting||!canAccess(meeting,req.user)) return res.status(403).json({message:"You do not have access to this task"});
  const allowedStatus=["pending","in-progress","completed","overdue","rejected"];
  if(req.body.status&&allowedStatus.includes(req.body.status)) task.status=req.body.status;
  if(typeof req.body.title==="string") task.title=req.body.title.trim();
  if(typeof req.body.assigneeName==="string") task.assigneeName=req.body.assigneeName;
  if(req.body.deadline) task.deadline=new Date(req.body.deadline);
  if(req.body.needsConfirmation!==undefined) task.needsConfirmation=Boolean(req.body.needsConfirmation);
  if(req.body.approved) {task.needsConfirmation=false;task.approvedAt=new Date();task.approvedBy=req.user._id;}
  await task.save();
  res.json(task);
};

const getGaps=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  res.json(await KnowledgeGap.find({meetingId:req.params.meetingId}).sort({createdAt:-1}));
};

const updateGap=async(req,res)=>{
  const gap=await KnowledgeGap.findById(req.params.gapId);
  if(!gap) return res.status(404).json({message:"Knowledge gap not found"});
  const meeting=await Meeting.findById(gap.meetingId);
  if(!meeting||!canAccess(meeting,req.user)) return res.status(403).json({message:"You do not have access to this meeting"});
  if(["open","resolved","dismissed"].includes(req.body.status)) gap.status=req.body.status;
  if(typeof req.body.topic==="string") gap.topic=req.body.topic;
  gap.correctedBy=req.user._id;gap.correctedAt=new Date();
  await gap.save();
  res.json(gap);
};

const translateCaption=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  if(!req.body.text||!req.body.targetLanguage) return res.status(400).json({message:"Text and targetLanguage are required"});
  try{
    const translatedText=await intelligence.translateText(req.body.text,req.body.targetLanguage,req.body.sourceLanguage||"auto");
    res.json({translatedText,targetLanguage:req.body.targetLanguage});
  }catch(error){sendError(res,error,error.code==="AI_NOT_CONFIGURED"?503:500)}
};

const generateRecap=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const segments=await TranscriptSegment.find({meetingId:req.params.meetingId}).sort({startMs:1}).lean();
  const tasks=await MeetingTask.find({meetingId:req.params.meetingId,assigneeName:new RegExp(req.user.name||req.user.username,"i")});
  const mine=segments.filter(segment=>!segment.speakerUserId || segment.speakerUserId.toString()===req.user._id.toString());
  let summary="No participant-specific recap could be generated because no relevant transcript excerpts were found.";
  let generatedBy="heuristic";
  if(aiAvailable() && segments.length){
    try{
      summary=await chatCompletion([{role:"system",content:"Generate a participant-specific meeting recap. Only include responsibilities and decisions supported by the transcript. State unsupported or missing items clearly."},{role:"user",content:`Participant: ${req.user.name||req.user.username}\nTranscript:\n${segments.map(segment=>`${segment.speakerName}: ${segment.text}`).join("\n")}`}],{temperature:0.2});
      generatedBy="ai";
    }catch(error){
      summary=`Meeting had ${segments.length} transcript segments. AI recap generation was unavailable.`;
    }
  }else if(segments.length){
    summary=`Meeting contains ${segments.length} transcript segments. Configure AI to generate a personalized summary grounded in the transcript.`;
  }
  const recap=await MeetingRecap.findOneAndUpdate({meetingId:req.params.meetingId,userId:req.user._id},{
    meetingId:req.params.meetingId,userId:req.user._id,summary,
    responsibilities:tasks.map(task=>task.title),
    decisions:[],
    deadlines:tasks.filter(task=>task.deadline).map(task=>`${task.title}: ${task.deadline.toISOString().slice(0,10)}`),
    relevantExcerpts:(mine.length?mine:segments.slice(0,5)).slice(0,8).map(segment=>({text:segment.text,startMs:segment.startMs,speakerName:segment.speakerName})),
    generatedBy,lastGeneratedAt:new Date()
  },{upsert:true,new:true,setDefaultsOnInsert:true});
  res.json(recap);
};

const getMyRecap=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const recap=await MeetingRecap.findOne({meetingId:req.params.meetingId,userId:req.user._id});
  if(!recap) return res.status(404).json({message:"No recap generated yet"});
  res.json(recap);
};

const recordNetworkSnapshot=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const packetLoss=Number(req.body.packetLoss)||0;
  const rtt=Number(req.body.rtt)||0;
  const quality=packetLoss>8||rtt>300?"poor":packetLoss>3||rtt>180?"good":"excellent";
  const snapshot=await NetworkSnapshot.create({meetingId:req.params.meetingId,userId:req.user._id,rtt,packetLoss,jitter:Number(req.body.jitter)||0,availableOutgoingBitrate:Number(req.body.availableOutgoingBitrate)||0,framesPerSecond:Number(req.body.framesPerSecond)||0,resolution:req.body.resolution,quality});
  res.status(201).json(snapshot);
};

const getNetworkHealth=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const snapshots=await NetworkSnapshot.find({meetingId:req.params.meetingId,userId:req.user._id}).sort({createdAt:-1}).limit(30);
  res.json({snapshots,current:snapshots[0]||null});
};

const updateParticipantCost=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  if(authorized.meeting.hostUserId?.toString()!==req.user._id.toString()) return res.status(403).json({message:"Only the host can configure participant costs"});
  const participant=authorized.meeting.participants.find(item=>item.userId?.toString()===(req.body.participantUserId||req.user._id.toString()));
  if(!participant) return res.status(404).json({message:"Participant not found"});
  participant.hourlyRate=Math.max(0,Number(req.body.hourlyRate)||0);
  await authorized.meeting.save();
  res.json(participant);
};

const getMeetingCost=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const meeting=authorized.meeting;
  let participantCosts=meeting.participants.map(participant=>{
    let attendanceMs=participant.attendanceMs||0;
    if(!meeting.endedAt&&participant.joinedAt) attendanceMs=Math.max(0,Date.now()-participant.joinedAt.getTime());
    const attendanceHours=attendanceMs/3600000;
    return {participantUserId:participant.userId,username:participant.username,displayName:participant.displayName,attendanceHours:Number(attendanceHours.toFixed(4)),hourlyRate:Number(participant.hourlyRate||0),estimatedCost:Number((attendanceHours*(participant.hourlyRate||0)).toFixed(2))};
  });
  const totalHours=participantCosts.reduce((sum,item)=>sum+item.attendanceHours,0);
  const estimatedCost=participantCosts.reduce((sum,item)=>sum+item.estimatedCost,0);
  res.json({durationMs:meeting.endedAt?meeting.durationMs:Date.now()-meeting.startedAt.getTime(),totalParticipantHours:Number(totalHours.toFixed(4)),estimatedCost:Number(estimatedCost.toFixed(2)),participantCosts,estimate:true});
};

module.exports={listMeetings,createMeeting,getMeeting,joinMeeting,endMeeting,setRecordingConsent,getRecordingConsent,submitTranscript,transcribeAudio,getIceServers,searchMemory,askMemory,analyzeMeeting,getTasks,updateTask,getGaps,updateGap,translateCaption,generateRecap,getMyRecap,recordNetworkSnapshot,getNetworkHealth,updateParticipantCost,getMeetingCost};
