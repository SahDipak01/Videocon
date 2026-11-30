const test=require("node:test");
const assert=require("node:assert/strict");
const {getRecordingConsentStatus}=require("../services/meetingConsentService");

test("requires consent from every active participant",()=>{
  const status=getRecordingConsentStatus({participants:[
    {displayName:"Rahul",recordingConsent:true},
    {displayName:"Asha",recordingConsent:false},
    {displayName:"Former participant",recordingConsent:false,leftAt:new Date()}
  ]});

  assert.equal(status.recordingConsent,false);
  assert.equal(status.participantCount,2);
  assert.equal(status.consentedCount,1);
});

test("does not enable recording when a meeting has no active participants",()=>{
  const status=getRecordingConsentStatus({participants:[
    {displayName:"Former participant",recordingConsent:true,leftAt:new Date()}
  ]});

  assert.equal(status.recordingConsent,false);
  assert.equal(status.participantCount,0);
});
