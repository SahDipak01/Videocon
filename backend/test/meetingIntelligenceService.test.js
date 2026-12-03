const test=require("node:test");
const assert=require("node:assert/strict");
const {
  analyzeTranscript,
  deriveTaskStatus,
  escapeRegExp,
  getRetentionPolicy
}=require("../services/meetingIntelligenceService");

test("derives overdue status from deadline and completion state",()=>{
  const now=new Date("2026-06-15T12:00:00Z");
  assert.equal(deriveTaskStatus({status:"pending",deadline:"2026-06-10T00:00:00Z"},now),"overdue");
  assert.equal(deriveTaskStatus({status:"in-progress",deadline:"2026-06-14T23:59:59Z"},now),"overdue");
  assert.equal(deriveTaskStatus({status:"completed",deadline:"2026-06-10T00:00:00Z"},now),"completed");
  assert.equal(deriveTaskStatus({status:"rejected",deadline:"2026-06-10T00:00:00Z"},now),"rejected");
  assert.equal(deriveTaskStatus({status:"pending",deadline:"2026-06-20T00:00:00Z"},now),"pending");
  assert.equal(deriveTaskStatus({status:"overdue",deadline:null},now),"pending");
});

test("surfaces retention policy gap when no duration is configured",()=>{
  const previous=process.env.TRANSCRIPT_RETENTION_DAYS;
  delete process.env.TRANSCRIPT_RETENTION_DAYS;
  try{
    const unset=getRetentionPolicy();
    assert.equal(unset.configured,false);
    assert.equal(unset.retentionDays,null);
    assert.match(unset.note,/no transcript retention duration/i);

    process.env.TRANSCRIPT_RETENTION_DAYS="30";
    const configured=getRetentionPolicy();
    assert.equal(configured.configured,true);
    assert.equal(configured.retentionDays,30);
  }finally{
    if(previous===undefined) delete process.env.TRANSCRIPT_RETENTION_DAYS;
    else process.env.TRANSCRIPT_RETENTION_DAYS=previous;
  }
});

test("heuristic analysis detects questions, unresolved decisions, speaker-attributed tasks, and keeps uncertain priority unset",async()=>{
  const prevUrl=process.env.AI_API_BASE_URL;
  const prevKey=process.env.AI_API_KEY;
  delete process.env.AI_API_BASE_URL;
  delete process.env.AI_API_KEY;
  try{
    const result=await analyzeTranscript({
      meetingId:"m1",
      transcriptId:"t1",
      segments:[
        {speakerName:"Noah Patel",text:"I will make the API draft and note any architecture gaps before changing the existing meeting flow.",startMs:1000},
        {speakerName:"Maya Chen",text:"We still need product and legal to settle the retention period, and product to decide whether Northstar export is in release one.",startMs:2000},
        {speakerName:"Maya Chen",text:"Please share findings in the project channel by October 21.",startMs:2500},
        {speakerName:"Sofia",text:"Can I edit an extracted task?",startMs:3000},
        {speakerName:"Maya",text:"Decision: store transcript segments without raw audio.",startMs:4000}
      ]
    });
    assert.equal(result.extractedBy,"heuristic");
    assert.equal(result.tasks.length,2);
    assert.equal(result.tasks[0].assigneeName,"Noah Patel");
    assert.equal(result.tasks[0].priority,"uncertain");
    assert.equal(result.tasks[0].needsConfirmation,true);
    assert.equal(result.gaps.length,2);
    assert.equal(result.gaps[0].type,"unresolved-decision");
    assert.equal(result.gaps[1].type,"unanswered-question");
    assert.deepEqual(result.decisions,["store transcript segments without raw audio."]);
  }finally{
    if(prevUrl!==undefined) process.env.AI_API_BASE_URL=prevUrl;
    if(prevKey!==undefined) process.env.AI_API_KEY=prevKey;
  }
});

test("escapeRegExp escapes regex metacharacters in participant names",()=>{
  const escaped=escapeRegExp("Maya (Product) [Lead]+");
  const regex=new RegExp(`^${escaped}$`,"i");
  assert.equal(regex.test("Maya (Product) [Lead]+"),true);
  assert.equal(regex.test("Maya Product Lead"),false);
});

