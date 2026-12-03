const express=require("express");
const {requireAuth}=require("../middleware/authMiddleware");
const controller=require("../controllers/intelligenceController");
const router=express.Router();

router.use(requireAuth);

router.get("/meetings",controller.listMeetings);
router.post("/meetings",controller.createMeeting);
router.get("/meetings/:meetingId",controller.getMeeting);
router.post("/meetings/:meetingId/join",controller.joinMeeting);
router.post("/meetings/:meetingId/end",controller.endMeeting);
router.post("/meetings/:meetingId/consent",controller.setRecordingConsent);
router.get("/meetings/:meetingId/consent",controller.getRecordingConsent);
router.get("/meetings/:meetingId/ice-servers",controller.getIceServers);

router.get("/meetings/:meetingId/transcripts",controller.listTranscripts);
router.delete("/meetings/:meetingId/transcripts",controller.deleteTranscripts);
router.post("/meetings/:meetingId/transcripts",controller.submitTranscript);
router.post("/meetings/:meetingId/transcripts/audio",express.raw({type:"audio/*",limit:"3mb"}),controller.transcribeAudio);
router.post("/meetings/:meetingId/search",controller.searchMemory);
router.post("/meetings/:meetingId/ask",controller.askMemory);

router.post("/meetings/:meetingId/analyze",controller.analyzeMeeting);
router.get("/meetings/:meetingId/tasks",controller.getTasks);
router.patch("/tasks/:taskId",controller.updateTask);

router.get("/meetings/:meetingId/gaps",controller.getGaps);
router.patch("/gaps/:gapId",controller.updateGap);

router.post("/meetings/:meetingId/translate",controller.translateCaption);
router.post("/meetings/:meetingId/recaps",controller.generateRecap);
router.post("/meetings/:meetingId/recaps/email",controller.emailRecap);
router.get("/meetings/:meetingId/recaps/me",controller.getMyRecap);

router.post("/meetings/:meetingId/network",controller.recordNetworkSnapshot);
router.get("/meetings/:meetingId/network",controller.getNetworkHealth);
router.patch("/meetings/:meetingId/costs",controller.updateParticipantCost);
router.get("/meetings/:meetingId/cost",controller.getMeetingCost);

module.exports=router;
