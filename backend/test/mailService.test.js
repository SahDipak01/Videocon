const test=require("node:test");
const assert=require("node:assert/strict");
const {buildRecapDocument,normalizeRecipients,sendRecapEmail,mailConfigured}=require("../services/mailService");
const {resolveUserEmail}=require("../controllers/userController");
const {collectSelectedRecipientEmails}=require("../controllers/intelligenceController");

test("buildRecapDocument includes tasks, deadlines, knowledge gaps, unanswered questions, and decisions",()=>{
  const doc=buildRecapDocument({
    meeting:{title:"Weekly Product Review",meetingCode:"DEMO-101",startedAt:"2026-11-30T10:00:00Z"},
    user:{name:"Maya Chen",username:"maya@example.com"},
    recap:{
      summary:"Personalized summary for Maya Chen.",
      tasks:[{title:"Review API contract",assigneeName:"Maya Chen",status:"pending",priority:"high",deadline:"2026-12-05T00:00:00Z"}],
      deadlines:["Review API contract: 2026-12-05"],
      knowledgeGaps:[{type:"unresolved-decision",topic:"Northstar export scope",status:"open",suggestedFollowUp:"Product to confirm"}],
      unansweredQuestions:[{question:"Is Northstar export in release one?",status:"open",sourceExcerpt:"Is Northstar export included?"}],
      decisions:["Store transcript segments without raw audio."],
      relevantExcerpts:[{speakerName:"Maya Chen",startMs:65000,text:"Let us record that as an open gap."}]
    }
  });

  assert.equal(doc.subject,"Meeting Recap: Weekly Product Review (DEMO-101)");
  assert.match(doc.text,/Review API contract/);
  assert.match(doc.text,/2026-12-05/);
  assert.match(doc.text,/Northstar export scope/);
  assert.match(doc.text,/Is Northstar export in release one\?/);
  assert.match(doc.text,/Store transcript segments without raw audio\./);
  assert.match(doc.text,/\[01:05\] Maya Chen:/);
  assert.match(doc.html,/Weekly Product Review/);
  assert.match(doc.html,/Maya Chen/);
});

test("sendRecapEmail rejects invalid recipient or unconfigured SMTP without fabricating delivery",async()=>{
  const keys=["SMTP_HOST","SMTP_PORT","SMTP_USER","SMTP_PASS","SMTP_FROM"];
  const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  for(const key of keys) delete process.env[key];
  try{
    assert.equal(mailConfigured(),false);
    await assert.rejects(
      sendRecapEmail({to:"not-an-email",meeting:{title:"Sync"},user:{username:"alex"},recap:{summary:"Hi"}}),
      {code:"INVALID_RECIPIENT_EMAIL"}
    );
    await assert.rejects(
      sendRecapEmail({to:"alex@example.com",meeting:{title:"Sync"},user:{username:"alex"},recap:{summary:"Hi"}}),
      {code:"MAIL_NOT_CONFIGURED"}
    );
  }finally{
    for(const key of keys){
      if(previous[key]===undefined) delete process.env[key];
      else process.env[key]=previous[key];
    }
  }
});

test("resolveUserEmail prefers stored email and falls back to email-formatted username",()=>{
  assert.equal(resolveUserEmail({email:"maya@company.com",username:"maya"}),"maya@company.com");
  assert.equal(resolveUserEmail({username:"maya@company.com"}),"maya@company.com");
  assert.equal(resolveUserEmail({username:"maya"}),"");
});

test("normalizeRecipients and collectSelectedRecipientEmails include self and deduplicate selected participants",()=>{
  assert.deepEqual(
    normalizeRecipients(["Maya@Example.com","noah@example.com","maya@example.com"]),
    ["maya@example.com","noah@example.com"]
  );
  assert.throws(()=>normalizeRecipients(["valid@example.com","bad-email"]),{code:"INVALID_RECIPIENT_EMAIL"});

  const collected=collectSelectedRecipientEmails({
    selfEmail:"maya@example.com",
    joinedOthers:[
      {userId:"u2",email:"noah@example.com"},
      {userId:"u3",email:"sofia@example.com"}
    ],
    selectedParticipantIds:["u2"],
    selectedParticipantEmails:["noah@example.com"]
  });
  assert.deepEqual(collected,["maya@example.com","noah@example.com"]);
});

test("sendRecapEmail sends via Nodemailer to the user email and selected participants",async()=>{
  const nodemailer=require("nodemailer");
  const prevCreateTransport=nodemailer.createTransport;
  const keys=["SMTP_HOST","SMTP_PORT","SMTP_USER","SMTP_PASS","SMTP_FROM"];
  const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  process.env.SMTP_HOST="smtp.example.com";
  process.env.SMTP_PORT="587";
  process.env.SMTP_USER="sender@example.com";
  process.env.SMTP_PASS="app-password";
  process.env.SMTP_FROM="sender@example.com";

  let capturedMail=null;
  nodemailer.createTransport=()=>({
    async sendMail(options){
      capturedMail=options;
      return {messageId:"smtp-msg-99"};
    }
  });

  try{
    const result=await sendRecapEmail({
      to:["maya@example.com","noah@example.com"],
      meeting:{title:"Product Sync",meetingCode:"SYNC1"},
      user:{name:"Maya",username:"maya@example.com"},
      recap:{summary:"Summary text"}
    });
    assert.equal(result.provider,"smtp");
    assert.equal(result.messageId,"smtp-msg-99");
    assert.deepEqual(result.recipients,["maya@example.com","noah@example.com"]);
    assert.equal(capturedMail.to,"maya@example.com, noah@example.com");
  }finally{
    nodemailer.createTransport=prevCreateTransport;
    for(const key of keys){
      if(previous[key]===undefined) delete process.env[key];
      else process.env[key]=previous[key];
    }
  }
});
