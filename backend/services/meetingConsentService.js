const getRecordingConsentStatus=(meeting)=>{
  const activeParticipants=meeting.participants.filter(participant=>!participant.leftAt);
  const consentedCount=activeParticipants.filter(participant=>participant.recordingConsent).length;
  const allConsented=activeParticipants.length>0&&consentedCount===activeParticipants.length;

  return {
    recordingConsent:allConsented,
    participantCount:activeParticipants.length,
    consentedCount,
    participants:activeParticipants.map(participant=>({
      displayName:participant.displayName||participant.username||"Participant",
      consented:Boolean(participant.recordingConsent)
    }))
  };
};

const refreshRecordingConsent=meeting=>{
  meeting.recordingConsent=getRecordingConsentStatus(meeting).recordingConsent;
  return getRecordingConsentStatus(meeting);
};

const broadcastRecordingConsent=(io,meeting)=>{
  if(io) io.to(meeting.meetingCode).emit("consent-status",getRecordingConsentStatus(meeting));
};

module.exports={getRecordingConsentStatus,refreshRecordingConsent,broadcastRecordingConsent};
