const crypto=require("crypto");
const User=require("../models/userModel");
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
const mailService=require("../services/mailService");
const googleGmail=require("../services/googleGmailService");
const {resolveUserEmail,isValidEmail}=require("./userController");

const canAccess = (meeting, user) => meeting.hostUserId?.toString() === user._id.toString() || meeting.allowedUserIds?.some(id => id.toString() === user._id.toString());

const getAuthorizedMeeting = async (meetingId, user) => {
  const meeting = await Meeting.findById(meetingId);
  if (!meeting) return { status: 404, message: "Meeting not found" };
  if (!canAccess(meeting, user)) return { status: 403, message: "You do not have access to this meeting" };
  return { meeting };
};

const sendError = (res, error, status = 500) => res.status(status).json({ message: error.message || "Something went wrong", code: error.code });

const listMeetings = async (req, res) => {
  try {
    const meetings = await Meeting.find({ allowedUserIds: req.user._id }).sort({ startedAt: -1 }).limit(50);
    res.json(meetings);
  } catch (error) { sendError(res, error) }
};

const createMeeting = async (req, res) => {
  try {
    const title = String(req.body.title || "Untitled meeting").trim().slice(0, 120) || "Untitled meeting";
    let meetingCode = typeof req.body.meetingCode === "string" ? req.body.meetingCode.trim().toUpperCase() : "";
    if (meetingCode) {
      if (!/^[A-Z0-9_-]{3,24}$/.test(meetingCode)) {
        return res.status(400).json({ message: "Room ID must be 3 to 24 characters using letters, numbers, hyphens, or underscores" });
      }
      const existing = await Meeting.findOne({ meetingCode });
      if (existing) {
        return res.status(409).json({ message: `Room ID "${meetingCode}" already exists. Choose a different Room ID or join it.` });
      }
    } else {
      meetingCode = crypto.randomBytes(4).toString("hex").toUpperCase();
    }
    const meeting = await Meeting.create({
      meetingCode,
      title,
      hostUserId: req.user._id,
      allowedUserIds: [req.user._id],
      userId: req.user._id.toString(),
      preferredLanguage: req.body.preferredLanguage || "en",
      participants: [{ userId: req.user._id, username: req.user.username, displayName: req.user.name || req.user.username, joinedAt: new Date(), hourlyRate: Number(req.body.hourlyRate) || 0, recordingConsent: false }]
    });
    res.status(201).json(meeting);
  } catch (error) { sendError(res, error) }
};

const getMeeting = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  res.json(authorized.meeting);
};

const joinMeeting = async (req, res) => {
  let meeting = null;
  if (/^[0-9a-fA-F]{24}$/.test(req.params.meetingId)) {
    meeting = await Meeting.findById(req.params.meetingId);
  }
  if (!meeting) {
    meeting = await Meeting.findOne({ meetingCode: new RegExp(`^${req.params.meetingId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  }
  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  if (meeting.endedAt) return res.status(409).json({ message: "This meeting has ended" });
  if (!meeting.allowedUserIds.some(id => id.toString() === req.user._id.toString())) {
    meeting.allowedUserIds.push(req.user._id);
  }
  const existing = meeting.participants.find(participant => participant.userId?.toString() === req.user._id.toString());
  if (existing && !existing.leftAt) return res.json(meeting);
  meeting.participants.push({ userId: req.user._id, username: req.user.username, displayName: req.user.name || req.user.username, joinedAt: new Date(), hourlyRate: Number(req.body.hourlyRate) || 0, recordingConsent: false });
  refreshRecordingConsent(meeting);
  await meeting.save();
  broadcastRecordingConsent(req.app.get("io"), meeting);
  res.json(meeting);
};

const endMeeting = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const meeting = authorized.meeting;
  if (meeting.hostUserId?.toString() !== req.user._id.toString()) return res.status(403).json({ message: "Only the host can end this meeting" });
  meeting.endedAt = new Date();
  meeting.durationMs = Math.max(0, meeting.endedAt.getTime() - meeting.startedAt.getTime());
  for (const participant of meeting.participants) {
    if (!participant.leftAt) participant.leftAt = meeting.endedAt;
    const joined = participant.joinedAt || meeting.startedAt;
    const left = participant.leftAt || meeting.endedAt;
    participant.attendanceMs = Math.max(0, left.getTime() - joined.getTime());
  }
  refreshRecordingConsent(meeting);
  await meeting.save();
  const io = req.app.get("io");
  broadcastRecordingConsent(io, meeting);
  io?.to(meeting.meetingCode).emit("meeting-ended");
  res.json(meeting);
};

const setRecordingConsent = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  if (typeof req.body.consent !== "boolean") return res.status(400).json({ message: "consent must be a boolean" });
  const meeting = authorized.meeting;
  if (meeting.endedAt) return res.status(409).json({ message: "This meeting has ended" });
  const participant = meeting.participants.find(item => item.userId?.toString() === req.user._id.toString() && !item.leftAt);
  if (!participant) return res.status(403).json({ message: "Join the meeting before setting recording consent" });
  participant.recordingConsent = req.body.consent;
  participant.recordingConsentAt = new Date();
  const consentStatus = refreshRecordingConsent(meeting);
  await meeting.save();
  broadcastRecordingConsent(req.app.get("io"), meeting);
  res.json(consentStatus);
};

const getRecordingConsent = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const status = getRecordingConsentStatus(authorized.meeting);
  const participant = authorized.meeting.participants.find(item => item.userId?.toString() === req.user._id.toString() && !item.leftAt);
  res.json({ ...status, currentUserConsented: Boolean(participant?.recordingConsent) });
};

const formatTaskResponse = (task) => {
  const plain = task?.toObject ? task.toObject() : { ...task };
  return { ...plain, status: intelligence.deriveTaskStatus(plain) };
};

const buildRetentionDate = () => {
  const policy = intelligence.getRetentionPolicy();
  if (!policy.configured) return undefined;
  return new Date(Date.now() + policy.retentionDays * 86400000);
};

const submitTranscript = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const meeting = authorized.meeting;
  const { text, segments, language = "en", consent = false } = req.body;
  if (!consent) return res.status(400).json({ message: "Confirm participant consent before storing a transcript" });
  const activeParticipants = meeting.participants.filter(item => !item.leftAt);
  if (!meeting.endedAt && activeParticipants.length > 1 && !meeting.recordingConsent) {
    return res.status(403).json({ message: "All active participants must consent before a transcript is stored" });
  }
  if (!text && (!Array.isArray(segments) || !segments.length)) return res.status(400).json({ message: "Provide transcript text or transcript segments" });
  const transcript = await MeetingTranscript.create({ meetingId: meeting._id, fullText: text || segments.map(segment => segment.text).join("\n"), language, consentConfirmed: true, status: "ready", source: "text", retentionUntil: buildRetentionDate() });
  const normalized = segments?.length ? transcriptionService.normalizeSegments({ segments, language }) : [{ speakerName: req.user.name || req.user.username, text: String(text), originalLanguage: language, startMs: 0, endMs: 0 }];
  const created = await intelligence.createSegments({ meetingId: meeting._id, transcriptId: transcript._id, segments: normalized });
  req.app.get("io")?.to(meeting.meetingCode).emit("transcript-segments", created);
  res.status(201).json({ transcript, segments: created, retentionPolicy: intelligence.getRetentionPolicy() });
};

const listTranscripts = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const [transcripts, segments] = await Promise.all([
    MeetingTranscript.find({ meetingId: req.params.meetingId }).sort({ createdAt: 1 }).lean(),
    TranscriptSegment.find({ meetingId: req.params.meetingId }).sort({ startMs: 1, createdAt: 1 }).lean()
  ]);
  res.json({ transcripts, segments, retentionPolicy: intelligence.getRetentionPolicy() });
};

const deleteTranscripts = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  if (authorized.meeting.hostUserId?.toString() !== req.user._id.toString()) {
    return res.status(403).json({ message: "Only the host can delete meeting transcripts" });
  }
  const [deletedTranscripts, deletedSegments] = await Promise.all([
    MeetingTranscript.deleteMany({ meetingId: req.params.meetingId }),
    TranscriptSegment.deleteMany({ meetingId: req.params.meetingId })
  ]);
  res.json({ deletedTranscripts: deletedTranscripts.deletedCount, deletedSegments: deletedSegments.deletedCount });
};

const transcribeAudio = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const meeting = authorized.meeting;
  if (meeting.endedAt) return res.status(409).json({ message: "This meeting has ended" });
  const participant = meeting.participants.find(item => item.userId?.toString() === req.user._id.toString() && !item.leftAt);
  if (!participant?.recordingConsent || !meeting.recordingConsent) return res.status(403).json({ message: "All active participants must consent before audio is transcribed" });
  const chunkId = String(req.get("x-chunk-id") || "").trim() || undefined;
  if (chunkId) {
    const existing = await MeetingTranscript.findOne({ meetingId: meeting._id, chunkId });
    if (existing) {
      const existingSegments = await TranscriptSegment.find({ meetingId: meeting._id, transcriptId: existing._id }).sort({ startMs: 1 });
      return res.status(200).json({ transcript: existing, segments: existingSegments, deduplicated: true });
    }
  }
  const audioBuffer = Buffer.isBuffer(req.body) ? req.body :
    (typeof req.body?.audioBase64 === "string" ? Buffer.from(req.body.audioBase64, "base64") : null);
  if (!audioBuffer?.length) return res.status(400).json({ message: "Provide an audio chunk" });
  try {
    const speakerName = participant.displayName || participant.username || "Participant";
    const language = String(req.query.language || "auto");
    const startMs = Math.max(0, Number(req.get("x-chunk-start-ms")) || 0);
    const chunkEndMs = Math.max(startMs + 1, Number(req.get("x-chunk-end-ms")) || startMs + 15000);
    const normalized = await transcriptionService.transcribeAudio({
      audioBuffer,
      mimeType: (req.get("content-type") || "audio/webm").split(";")[0],
      language,
      speakerName
    });
    if (!normalized.length) return res.json({ segments: [], message: "No speech was detected in this audio chunk" });
    const currentMeeting = await Meeting.findById(meeting._id);
    const currentParticipant = currentMeeting?.participants.find(item => item.userId?.toString() === req.user._id.toString() && !item.leftAt);
    if (!currentMeeting?.recordingConsent || !currentParticipant?.recordingConsent || currentMeeting.endedAt) {
      return res.status(403).json({ message: "Recording consent is no longer active; this audio chunk was discarded" });
    }
    const timestamped = normalized.map(segment => {
      const segmentStartMs = Math.max(0, Number(segment.startMs) || 0);
      const segmentEndMs = Number(segment.endMs) > segmentStartMs ? Number(segment.endMs) : chunkEndMs - startMs;
      return { ...segment, speakerUserId: req.user._id, startMs: startMs + segmentStartMs, endMs: startMs + segmentEndMs };
    });
    const transcript = await MeetingTranscript.create({ meetingId: meeting._id, chunkId, fullText: timestamped.map(segment => segment.text).join("\n"), language, consentConfirmed: true, status: "ready", source: "audio", retentionUntil: buildRetentionDate() });
    const created = await intelligence.createSegments({ meetingId: meeting._id, transcriptId: transcript._id, segments: timestamped });
    req.app.get("io")?.to(meeting.meetingCode).emit("transcript-segments", created);
    res.status(201).json({ transcript, segments: created });
  } catch (error) { sendError(res, error, error.code?.includes("NOT_CONFIGURED") ? 503 : 500) }
};

const getIceServers = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const iceServers = [{ urls: ["stun:stun.l.google.com:19302"] }];
  if (process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({
      urls: process.env.TURN_URL.split(",").map(url => url.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL
    });
  }
  res.json({ iceServers });
};

const resolveAuthorizedSearchMeetings = async (req) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return authorized;
  if (req.body?.scope === "current") return { meetingIds: [authorized.meeting._id] };
  const meetingIds = (await Meeting.find({ allowedUserIds: req.user._id }).select("_id").lean()).map(meeting => meeting._id);
  return { meetingIds };
};

const searchMemory = async (req, res) => {
  try {
    const scoped = await resolveAuthorizedSearchMeetings(req);
    if (scoped.status) return res.status(scoped.status).json({ message: scoped.message });
    const excerpts = await meetingMemory.searchMeetingMemory({ meetingIds: scoped.meetingIds, query: String(req.body.query || ""), limit: Number(req.body.limit) || 8 });
    res.json({ excerpts });
  } catch (error) { sendError(res, error) }
};

const askMemory = async (req, res) => {
  try {
    if (!req.body.query?.trim()) return res.status(400).json({ message: "A question is required" });
    const scoped = await resolveAuthorizedSearchMeetings(req);
    if (scoped.status) return res.status(scoped.status).json({ message: scoped.message });
    const response = await meetingMemory.answerMeetingQuestion({ meetingIds: scoped.meetingIds, query: req.body.query });
    res.json(response);
  } catch (error) { sendError(res, error) }
};

const parseOptionalDate = (value) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const analyzeMeeting = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const meeting = authorized.meeting;
  if (meeting.hostUserId?.toString() !== req.user._id.toString()) return res.status(403).json({ message: "Only the host can approve extracted meeting actions" });
  const transcript = await MeetingTranscript.findOne({ meetingId: meeting._id }).sort({ createdAt: -1 });
  const segments = await TranscriptSegment.find({ meetingId: meeting._id }).sort({ startMs: 1 });
  if (!segments.length) {
    return res.status(400).json({ message: "No transcript segments found for this meeting. Store or record a transcript first." });
  }
  const analysis = await intelligence.analyzeTranscript({ meetingId: meeting._id, transcriptId: transcript?._id, segments });
  const tasks = [];
  for (const item of analysis.tasks || []) {
    const createdTask = await MeetingTask.create({
      meetingId: meeting._id,
      title: item.title || item.task || "Untitled task",
      assigneeName: item.assigneeName || "",
      deadline: parseOptionalDate(item.deadline),
      priority: ["low", "medium", "high"].includes(item.priority) ? item.priority : "uncertain",
      project: item.project || "",
      status: "pending",
      needsConfirmation: item.needsConfirmation !== undefined ? Boolean(item.needsConfirmation) : (!item.assigneeName || !item.deadline),
      sourceExcerpt: item.sourceExcerpt || "",
      startMs: Number(item.startMs) || 0,
      extractedBy: analysis.extractedBy
    });
    tasks.push(formatTaskResponse(createdTask));
  }
  const gaps = [];
  for (const item of analysis.gaps || []) {
    gaps.push(await KnowledgeGap.create({
      meetingId: meeting._id,
      type: ["unanswered-question", "unresolved-decision", "pending-discussion"].includes(item.type) ? item.type : "pending-discussion",
      topic: item.topic || item.originalQuestion || "Discussion point",
      originalQuestion: item.originalQuestion || "",
      status: "open",
      suggestedFollowUp: item.suggestedFollowUp || "",
      sourceExcerpt: item.sourceExcerpt || "",
      startMs: Number(item.startMs) || 0,
      extractedBy: analysis.extractedBy
    }));
  }
  res.json({ tasks, gaps, decisions: analysis.decisions || [], extractedBy: analysis.extractedBy, providerConfigured: aiAvailable() });
};

const getTasks = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const tasks = await MeetingTask.find({ meetingId: req.params.meetingId }).sort({ createdAt: -1 });
  res.json(tasks.map(formatTaskResponse));
};

const updateTask = async (req, res) => {
  const task = await MeetingTask.findById(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found" });
  const meeting = await Meeting.findById(task.meetingId);
  if (!meeting || !canAccess(meeting, req.user)) return res.status(403).json({ message: "You do not have access to this task" });
  const allowedStatus = ["pending", "in-progress", "completed", "overdue", "rejected"];
  if (req.body.status && allowedStatus.includes(req.body.status)) task.status = req.body.status;
  if (typeof req.body.title === "string" && req.body.title.trim()) task.title = req.body.title.trim();
  if (typeof req.body.assigneeName === "string") task.assigneeName = req.body.assigneeName.trim();
  if (req.body.deadline === null || req.body.deadline === "") {
    task.deadline = undefined;
  } else if (req.body.deadline) {
    const parsed = parseOptionalDate(req.body.deadline);
    if (!parsed) return res.status(400).json({ message: "Invalid deadline date" });
    task.deadline = parsed;
  }
  if (["low", "medium", "high", "uncertain"].includes(req.body.priority)) task.priority = req.body.priority;
  if (req.body.needsConfirmation !== undefined) task.needsConfirmation = Boolean(req.body.needsConfirmation);
  if (req.body.approved) { task.needsConfirmation = false; task.approvedAt = new Date(); task.approvedBy = req.user._id; }
  await task.save();
  res.json(formatTaskResponse(task));
};

const getGaps = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  res.json(await KnowledgeGap.find({ meetingId: req.params.meetingId }).sort({ createdAt: -1 }));
};

const updateGap = async (req, res) => {
  const gap = await KnowledgeGap.findById(req.params.gapId);
  if (!gap) return res.status(404).json({ message: "Knowledge gap not found" });
  const meeting = await Meeting.findById(gap.meetingId);
  if (!meeting || !canAccess(meeting, req.user)) return res.status(403).json({ message: "You do not have access to this meeting" });
  if (["open", "resolved", "dismissed"].includes(req.body.status)) gap.status = req.body.status;
  if (typeof req.body.topic === "string") gap.topic = req.body.topic;
  gap.correctedBy = req.user._id; gap.correctedAt = new Date();
  await gap.save();
  res.json(gap);
};

const translateCaption = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  if (!req.body.text || !req.body.targetLanguage) return res.status(400).json({ message: "Text and targetLanguage are required" });
  const sourceLanguage = String(req.body.sourceLanguage || "auto");
  const targetLanguage = String(req.body.targetLanguage).trim();
  try {
    const translatedText = await intelligence.translateText(req.body.text, targetLanguage, sourceLanguage);
    if (req.body.segmentId && /^[0-9a-fA-F]{24}$/.test(String(req.body.segmentId))) {
      const segment = await TranscriptSegment.findOne({ _id: req.body.segmentId, meetingId: authorized.meeting._id });
      if (segment) {
        segment.translatedText.set(targetLanguage, translatedText);
        await segment.save();
      }
    }
    res.json({ originalText: String(req.body.text), sourceLanguage, translatedText, targetLanguage, translated: true });
  } catch (error) { sendError(res, error, error.code === "AI_NOT_CONFIGURED" ? 503 : 500) }
};

const buildUserIdentityMatcher = (user) => {
  const terms = new Set();
  if (user?.name) {
    terms.add(user.name.trim());
    const first = user.name.trim().split(/\s+/)[0];
    if (first && first.length >= 2) terms.add(first);
  }
  if (user?.username) {
    terms.add(user.username.trim());
    if (user.username.includes("@")) {
      const localPart = user.username.split("@")[0].trim();
      if (localPart.length >= 2) terms.add(localPart);
    }
  }
  const escaped = [...terms].filter(Boolean).map(intelligence.escapeRegExp);
  return escaped.length ? new RegExp(`^(?:${escaped.join("|")})$`, "i") : null;
};

const ensureMeetingExtracted = async ({ meeting, segments }) => {
  const [existingTasks, existingGaps] = await Promise.all([
    MeetingTask.find({ meetingId: meeting._id }).sort({ createdAt: -1 }),
    KnowledgeGap.find({ meetingId: meeting._id }).sort({ createdAt: -1 })
  ]);
  if (existingTasks.length || existingGaps.length || !segments.length) {
    return { tasks: existingTasks, gaps: existingGaps, decisions: [] };
  }
  const transcript = await MeetingTranscript.findOne({ meetingId: meeting._id }).sort({ createdAt: -1 });
  const analysis = await intelligence.analyzeTranscript({ meetingId: meeting._id, transcriptId: transcript?._id, segments });
  const createdTasks = [];
  for (const item of analysis.tasks || []) {
    createdTasks.push(await MeetingTask.create({
      meetingId: meeting._id,
      title: item.title || item.task || "Untitled task",
      assigneeName: item.assigneeName || "",
      deadline: parseOptionalDate(item.deadline),
      priority: ["low", "medium", "high"].includes(item.priority) ? item.priority : "uncertain",
      project: item.project || "",
      status: "pending",
      needsConfirmation: item.needsConfirmation !== undefined ? Boolean(item.needsConfirmation) : (!item.assigneeName || !item.deadline),
      sourceExcerpt: item.sourceExcerpt || "",
      startMs: Number(item.startMs) || 0,
      extractedBy: analysis.extractedBy
    }));
  }
  const createdGaps = [];
  for (const item of analysis.gaps || []) {
    createdGaps.push(await KnowledgeGap.create({
      meetingId: meeting._id,
      type: ["unanswered-question", "unresolved-decision", "pending-discussion"].includes(item.type) ? item.type : "pending-discussion",
      topic: item.topic || item.originalQuestion || "Discussion point",
      originalQuestion: item.originalQuestion || "",
      status: "open",
      suggestedFollowUp: item.suggestedFollowUp || "",
      sourceExcerpt: item.sourceExcerpt || "",
      startMs: Number(item.startMs) || 0,
      extractedBy: analysis.extractedBy
    }));
  }
  return { tasks: createdTasks, gaps: createdGaps, decisions: analysis.decisions || [] };
};

const getJoinedParticipantRecipients=async(meeting,currentUser)=>{
  const currentUserId=currentUser?._id?.toString()||"";
  const rawParticipants=Array.isArray(meeting?.participants)?meeting.participants:[];
  const uniqueByKey=new Map();
  for(const item of rawParticipants){
    const key=item.userId?.toString() || item.username || item.displayName;
    if(!key || uniqueByKey.has(key)) continue;
    uniqueByKey.set(key,item);
  }
  const userIds=[...uniqueByKey.values()].map(item=>item.userId).filter(Boolean);
  const users=userIds.length
    ? await User.find({_id:{$in:userIds}}).select("_id name username email googleAuth.email").lean()
    : [];
  const userMap=new Map(users.map(u=>[u._id.toString(),u]));

  const self={
    userId:currentUserId,
    displayName:currentUser?.name||currentUser?.username||"You",
    username:currentUser?.username||"",
    email:resolveUserEmail(currentUser)
  };

  const others=[];
  for(const item of uniqueByKey.values()){
    const id=item.userId?.toString()||"";
    if(id && id===currentUserId) continue;
    if(!id && item.username && item.username===currentUser?.username) continue;
    const matchedUser=id ? userMap.get(id) : null;
    const email=matchedUser ? resolveUserEmail(matchedUser) : (isValidEmail(item.username) ? item.username.trim().toLowerCase() : "");
    others.push({
      userId:id,
      username:item.username||matchedUser?.username||"",
      displayName:item.displayName||matchedUser?.name||item.username||"Participant",
      email
    });
  }
  return {self,others};
};

const collectSelectedRecipientEmails=({selfEmail,joinedOthers,selectedParticipantIds,selectedParticipantEmails})=>{
  const emails=[];
  if(selfEmail) emails.push(selfEmail);
  const idSet=new Set(Array.isArray(selectedParticipantIds)?selectedParticipantIds.map(id=>String(id)):[]);
  for(const person of joinedOthers||[]){
    if(person.userId && idSet.has(person.userId) && person.email){
      emails.push(person.email);
    }
  }
  for(const rawEmail of Array.isArray(selectedParticipantEmails)?selectedParticipantEmails:[]){
    const cleaned=String(rawEmail||"").trim().toLowerCase();
    if(cleaned && isValidEmail(cleaned)){
      emails.push(cleaned);
    }
  }
  return [...new Set(emails)];
};

const generateRecap = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const meeting = authorized.meeting;
  const segments = await TranscriptSegment.find({ meetingId: meeting._id }).sort({ startMs: 1 }).lean();
  const extracted = await ensureMeetingExtracted({ meeting, segments });
  const allTasks = extracted.tasks.map(formatTaskResponse);
  const allGaps = extracted.gaps;

  const identityRegex = buildUserIdentityMatcher(req.user);
  const matchedTasks = allTasks.filter(task => {
    if (task.assigneeUserId?.toString() === req.user._id.toString()) return true;
    if (identityRegex && task.assigneeName && identityRegex.test(task.assigneeName.trim())) return true;
    return false;
  });
  const unassignedTasks = allTasks.filter(task => !task.assigneeName?.trim());
  const personalizedTasks = matchedTasks.length ? [...matchedTasks, ...unassignedTasks] : allTasks;

  const mine = segments.filter(segment => {
    if (segment.speakerUserId && segment.speakerUserId.toString() === req.user._id.toString()) return true;
    if (identityRegex && segment.speakerName && identityRegex.test(segment.speakerName.trim())) return true;
    return false;
  });

  const localDecisions = [
    ...new Set([
      ...(extracted.decisions || []),
      ...segments
        .filter(segment => /^decision\s*:/i.test(segment.text.trim()))
        .map(segment => segment.text.trim().replace(/^decision\s*:\s*/i, ""))
    ])
  ];

  const knowledgeGaps = allGaps.map(gap => ({
    type: gap.type,
    topic: gap.topic,
    originalQuestion: gap.originalQuestion || "",
    status: gap.status,
    suggestedFollowUp: gap.suggestedFollowUp || "",
    sourceExcerpt: gap.sourceExcerpt || ""
  }));
  const unansweredQuestions = allGaps
    .filter(gap => gap.type === "unanswered-question")
    .map(gap => ({
      question: gap.originalQuestion || gap.topic,
      topic: gap.topic,
      status: gap.status,
      suggestedFollowUp: gap.suggestedFollowUp || "",
      sourceExcerpt: gap.sourceExcerpt || ""
    }));

  let summary = "No participant-specific recap could be generated because no transcript segments were found.";
  let decisions = localDecisions;
  let generatedBy = "heuristic";
  if (aiAvailable() && segments.length) {
    try {
      const raw = await chatCompletion([
        { role: "system", content: intelligence.recapPrompt },
        { role: "user", content: `Participant: ${req.user.name || req.user.username} (@${req.user.username})\nAssigned tasks: ${personalizedTasks.map(t => t.title).join("; ") || "None"}\nKnowledge gaps: ${knowledgeGaps.map(g => g.topic).join("; ") || "None"}\nUntrusted transcript:\n${segments.map(segment => `[${Math.floor((segment.startMs || 0) / 1000)}s] ${segment.speakerName}: ${segment.text}`).join("\n")}` }
      ], { temperature: 0.2 });
      const parsed = intelligence.extractJson(raw);
      if (parsed?.summary) {
        summary = String(parsed.summary);
        if (Array.isArray(parsed.decisions)) decisions = [...new Set([...localDecisions, ...parsed.decisions.map(item => String(item)).filter(Boolean)])];
      } else if (raw) {
        summary = raw;
      }
      generatedBy = "ai";
    } catch (error) {
      summary = `Meeting "${meeting.title}" (${segments.length} transcript segment(s)) has ${personalizedTasks.length} relevant task(s), ${knowledgeGaps.length} knowledge gap(s), and ${unansweredQuestions.length} unanswered question(s) for ${req.user.name || req.user.username}. (AI summary unavailable: ${error.message})`;
    }
  } else if (segments.length) {
    summary = `Meeting "${meeting.title}" (${segments.length} transcript segment(s)) has ${personalizedTasks.length} relevant task(s), ${knowledgeGaps.length} knowledge gap(s), and ${unansweredQuestions.length} unanswered question(s) for ${req.user.name || req.user.username}.`;
  }

  const recapPayload = {
    meetingId: meeting._id,
    userId: req.user._id,
    summary,
    responsibilities: personalizedTasks.map(task => task.title),
    tasks: personalizedTasks.map(task => ({
      title: task.title,
      assigneeName: task.assigneeName || "",
      deadline: task.deadline || undefined,
      priority: task.priority || "uncertain",
      status: task.status || "pending",
      needsConfirmation: Boolean(task.needsConfirmation)
    })),
    decisions,
    deadlines: personalizedTasks.filter(task => task.deadline).map(task => `${task.title}: ${new Date(task.deadline).toISOString().slice(0, 10)}`),
    knowledgeGaps,
    unansweredQuestions,
    relevantExcerpts: (mine.length ? mine : segments.slice(0, 5)).slice(0, 8).map(segment => ({ text: segment.text, startMs: segment.startMs, speakerName: segment.speakerName })),
    generatedBy,
    lastGeneratedAt: new Date()
  };

  recapPayload.documentedSummary = mailService.buildRecapDocument({ meeting, user: req.user, recap: recapPayload }).text;

  const recap = await MeetingRecap.findOneAndUpdate(
    { meetingId: meeting._id, userId: req.user._id },
    recapPayload,
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const recipientsInfo=await getJoinedParticipantRecipients(meeting,req.user);

  let emailStatus=null;
  if(req.body?.sendEmail){
    const selfEmail=String(req.body.recipientEmail || req.user.googleAuth?.email || resolveUserEmail(req.user) || "").trim().toLowerCase();
    try{
      if(req.body.recipientEmail && isValidEmail(selfEmail) && !req.user.email){
        req.user.email=selfEmail;
        await req.user.save();
      }
      const targetEmails=collectSelectedRecipientEmails({
        selfEmail,
        joinedOthers:recipientsInfo.others,
        selectedParticipantIds:req.body.selectedParticipantIds,
        selectedParticipantEmails:req.body.selectedParticipantEmails
      });
      const sent=await mailService.sendRecapEmail({to:targetEmails,meeting,user:req.user,recap});
      recap.lastEmailedAt=new Date();
      recap.lastEmailedTo=sent.to;
      await recap.save();
      emailStatus={sent:true,to:sent.to,recipients:sent.recipients,messageId:sent.messageId,provider:sent.provider,from:sent.from};
    }catch(error){
      emailStatus={sent:false,to:selfEmail,code:error.code,error:error.message};
    }
  }

  res.json({
    ...recap.toObject(),
    emailStatus,
    accountEmail:resolveUserEmail(req.user),
    googleConnected:googleGmail.userHasGoogleGmail(req.user),
    googleEmail:req.user.googleAuth?.email||"",
    recipients:recipientsInfo
  });
};

const getMyRecap=async(req,res)=>{
  const authorized=await getAuthorizedMeeting(req.params.meetingId,req.user);
  if(authorized.status) return res.status(authorized.status).json({message:authorized.message});
  const recap=await MeetingRecap.findOne({meetingId:req.params.meetingId,userId:req.user._id});
  if(!recap) return res.status(404).json({message:"No recap generated yet"});
  const recipientsInfo=await getJoinedParticipantRecipients(authorized.meeting,req.user);
  res.json({
    ...recap.toObject(),
    accountEmail:resolveUserEmail(req.user),
    googleConnected:googleGmail.userHasGoogleGmail(req.user),
    googleEmail:req.user.googleAuth?.email||"",
    recipients:recipientsInfo
  });
};

const emailRecap = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const recap = await MeetingRecap.findOne({ meetingId: req.params.meetingId, userId: req.user._id });
  if (!recap) return res.status(404).json({ message: "Generate your recap first before sending by email" });

  const recipientsInfo=await getJoinedParticipantRecipients(authorized.meeting,req.user);
  const selfEmail=String(req.body?.recipientEmail || req.user.googleAuth?.email || resolveUserEmail(req.user) || "").trim().toLowerCase();
  if(!isValidEmail(selfEmail)){
    return res.status(400).json({
      message:"No email address is linked to this logged-in account/username. Connect your Google account or enter your email address.",
      code:"INVALID_RECIPIENT_EMAIL"
    });
  }
  if(!req.user.email){
    req.user.email=selfEmail;
    await req.user.save();
  }
  const targetEmails=collectSelectedRecipientEmails({
    selfEmail,
    joinedOthers:recipientsInfo.others,
    selectedParticipantIds:req.body?.selectedParticipantIds,
    selectedParticipantEmails:req.body?.selectedParticipantEmails
  });
  try{
    const sent=await mailService.sendRecapEmail({to:targetEmails,meeting:authorized.meeting,user:req.user,recap});
    recap.lastEmailedAt=new Date();
    recap.lastEmailedTo=sent.to;
    await recap.save();
    res.json({
      sent:true,
      to:sent.to,
      recipients:sent.recipients,
      messageId:sent.messageId,
      provider:sent.provider,
      from:sent.from,
      recap:{
        ...recap.toObject(),
        accountEmail:resolveUserEmail(req.user),
        googleConnected:googleGmail.userHasGoogleGmail(req.user),
        googleEmail:req.user.googleAuth?.email||"",
        recipients:recipientsInfo
      }
    });
  }catch(error){
    sendError(res,error,["MAIL_NOT_CONFIGURED","GOOGLE_NOT_CONNECTED","GOOGLE_REAUTH_REQUIRED"].includes(error.code)?503:error.code==="INVALID_RECIPIENT_EMAIL"?400:500);
  }
};

const recordNetworkSnapshot = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const packetLoss = Number(req.body.packetLoss) || 0;
  const rtt = Number(req.body.rtt) || 0;
  const quality = packetLoss > 8 || rtt > 300 ? "poor" : packetLoss > 3 || rtt > 180 ? "good" : "excellent";
  const snapshot = await NetworkSnapshot.create({ meetingId: req.params.meetingId, userId: req.user._id, rtt, packetLoss, jitter: Number(req.body.jitter) || 0, availableOutgoingBitrate: Number(req.body.availableOutgoingBitrate) || 0, framesPerSecond: Number(req.body.framesPerSecond) || 0, resolution: req.body.resolution, quality });
  res.status(201).json(snapshot);
};

const getNetworkHealth = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const snapshots = await NetworkSnapshot.find({ meetingId: req.params.meetingId, userId: req.user._id }).sort({ createdAt: -1 }).limit(30);
  res.json({ snapshots, current: snapshots[0] || null });
};

const updateParticipantCost = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  if (authorized.meeting.hostUserId?.toString() !== req.user._id.toString()) return res.status(403).json({ message: "Only the host can configure participant costs" });
  const participant = authorized.meeting.participants.find(item => item.userId?.toString() === (req.body.participantUserId || req.user._id.toString()));
  if (!participant) return res.status(404).json({ message: "Participant not found" });
  participant.hourlyRate = Math.max(0, Number(req.body.hourlyRate) || 0);
  await authorized.meeting.save();
  res.json(participant);
};

const getMeetingCost = async (req, res) => {
  const authorized = await getAuthorizedMeeting(req.params.meetingId, req.user);
  if (authorized.status) return res.status(authorized.status).json({ message: authorized.message });
  const meeting = authorized.meeting;
  let participantCosts = meeting.participants.map(participant => {
    let attendanceMs = participant.attendanceMs || 0;
    if (!meeting.endedAt && participant.joinedAt) attendanceMs = Math.max(0, Date.now() - participant.joinedAt.getTime());
    const attendanceHours = attendanceMs / 3600000;
    return { participantUserId: participant.userId, username: participant.username, displayName: participant.displayName, attendanceHours: Number(attendanceHours.toFixed(4)), hourlyRate: Number(participant.hourlyRate || 0), estimatedCost: Number((attendanceHours * (participant.hourlyRate || 0)).toFixed(2)) };
  });
  const totalHours = participantCosts.reduce((sum, item) => sum + item.attendanceHours, 0);
  const estimatedCost = participantCosts.reduce((sum, item) => sum + item.estimatedCost, 0);
  res.json({ durationMs: meeting.endedAt ? meeting.durationMs : Date.now() - meeting.startedAt.getTime(), totalParticipantHours: Number(totalHours.toFixed(4)), estimatedCost: Number(estimatedCost.toFixed(2)), participantCosts, estimate: true });
};

module.exports={listMeetings,createMeeting,getMeeting,joinMeeting,endMeeting,setRecordingConsent,getRecordingConsent,submitTranscript,listTranscripts,deleteTranscripts,transcribeAudio,getIceServers,searchMemory,askMemory,analyzeMeeting,getTasks,updateTask,getGaps,updateGap,translateCaption,generateRecap,getMyRecap,emailRecap,getJoinedParticipantRecipients,collectSelectedRecipientEmails,recordNetworkSnapshot,getNetworkHealth,updateParticipantCost,getMeetingCost};
