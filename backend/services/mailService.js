const nodemailer = require("nodemailer");
const googleGmail=require("./googleGmailService");

const getMailConfig = () => {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  const from = (process.env.SMTP_FROM || user || "").trim();
  return { host, port, secure, user, pass, from };
};

const mailConfigured = () => {
  const cfg = getMailConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
};

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, ch => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;"
}[ch]));

const formatTime = (ms = 0) => {
  const total = Math.max(0, Math.floor(Number(ms) / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

const formatDate = (value) => {
  if (!value) return "No deadline identified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "No deadline identified" : date.toISOString().slice(0, 10);
};

const buildRecapDocument = ({ meeting, user, recap }) => {
  const title = meeting?.title || "Untitled meeting";
  const roomCode = meeting?.meetingCode || "N/A";
  const meetingDate = meeting?.startedAt ? new Date(meeting.startedAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const participantLabel = `${user?.name || user?.username || "Participant"} (@${user?.username || "user"})`;

  const tasks = Array.isArray(recap?.tasks) ? recap.tasks : [];
  const deadlines = Array.isArray(recap?.deadlines) ? recap.deadlines : [];
  const gaps = Array.isArray(recap?.knowledgeGaps) ? recap.knowledgeGaps : [];
  const questions = Array.isArray(recap?.unansweredQuestions) ? recap.unansweredQuestions : [];
  const decisions = Array.isArray(recap?.decisions) ? recap.decisions : [];
  const excerpts = Array.isArray(recap?.relevantExcerpts) ? recap.relevantExcerpts : [];

  const textLines = [
    `CONVO MEETING RECAP DOCUMENT`,
    `========================================`,
    `Meeting: ${title} (Room ID: ${roomCode})`,
    `Date: ${meetingDate}`,
    `Account: ${participantLabel}`,
    `Generated: ${new Date(recap?.lastGeneratedAt || Date.now()).toISOString()}`,
    ``,
    `1. PERSONALIZED MEETING SUMMARY`,
    `----------------------------------------`,
    recap?.summary || "No summary generated.",
    ``,
    `2. PERSONALIZED TASKS & DEADLINES`,
    `----------------------------------------`,
    ...(tasks.length
      ? tasks.map((task, idx) => `${idx + 1}. ${task.title} | Assignee: ${task.assigneeName || "Unassigned"} | Status: ${task.status || "pending"} | Priority: ${task.priority || "uncertain"} | Deadline: ${formatDate(task.deadline)}`)
      : ["No tasks identified for your account."]),
    ...(deadlines.length ? [``, `Deadlines summary:`, ...deadlines.map(item => `- ${item}`)] : []),
    ``,
    `3. KNOWLEDGE GAPS`,
    `----------------------------------------`,
    ...(gaps.length
      ? gaps.map((gap, idx) => `${idx + 1}. [${gap.type || "gap"} | ${gap.status || "open"}] ${gap.topic}${gap.suggestedFollowUp ? ` — Follow-up: ${gap.suggestedFollowUp}` : ""}`)
      : ["No knowledge gaps recorded."]),
    ``,
    `4. UNANSWERED QUESTIONS`,
    `----------------------------------------`,
    ...(questions.length
      ? questions.map((item, idx) => `${idx + 1}. [${item.status || "open"}] ${item.question || item.topic}${item.suggestedFollowUp ? ` — Follow-up: ${item.suggestedFollowUp}` : ""}`)
      : ["No unanswered questions recorded."]),
    ``,
    `5. DECISIONS`,
    `----------------------------------------`,
    ...(decisions.length ? decisions.map((item, idx) => `${idx + 1}. ${item}`) : ["No finalized decisions recorded."]),
    ``,
    `6. RELEVANT TRANSCRIPT EXCERPTS`,
    `----------------------------------------`,
    ...(excerpts.length
      ? excerpts.map(item => `[${formatTime(item.startMs)}] ${item.speakerName || "Participant"}: ${item.text}`)
      : ["No transcript excerpts available."])
  ];

  const text = textLines.join("\n");

  const htmlList = (items, emptyText, render) => items.length
    ? `<ul>${items.map(render).join("")}</ul>`
    : `<p style="color:#666;">${escapeHtml(emptyText)}</p>`;

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;margin:0 auto;color:#1f2421;line-height:1.55;">
      <div style="padding:20px 24px;background:#24352b;color:#ffffff;border-radius:12px 12px 0 0;">
        <p style="margin:0;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;opacity:.8;">Convo Meeting Intelligence</p>
        <h1 style="margin:6px 0 4px;font-size:22px;">${escapeHtml(title)}</h1>
        <p style="margin:0;font-size:13px;opacity:.9;">Room ID: <strong>${escapeHtml(roomCode)}</strong> · Date: ${escapeHtml(meetingDate)} · For: ${escapeHtml(participantLabel)}</p>
      </div>
      <div style="padding:24px;border:1px solid #e2ddd4;border-top:0;border-radius:0 0 12px 12px;background:#ffffff;">
        <h2 style="font-size:16px;margin-top:0;">Personalized Meeting Summary</h2>
        <p>${escapeHtml(recap?.summary || "No summary generated.")}</p>

        <h2 style="font-size:16px;margin-top:20px;">Personalized Tasks &amp; Deadlines</h2>
        ${htmlList(tasks, "No tasks identified for your account.", task => `<li><strong>${escapeHtml(task.title)}</strong> — Assignee: ${escapeHtml(task.assigneeName || "Unassigned")}, Status: <em>${escapeHtml(task.status || "pending")}</em>, Priority: ${escapeHtml(task.priority || "uncertain")}, Deadline: ${escapeHtml(formatDate(task.deadline))}</li>`)}

        <h2 style="font-size:16px;margin-top:20px;">Knowledge Gaps</h2>
        ${htmlList(gaps, "No knowledge gaps recorded.", gap => `<li><strong>[${escapeHtml(gap.type || "gap")} · ${escapeHtml(gap.status || "open")}]</strong> ${escapeHtml(gap.topic)}${gap.suggestedFollowUp ? ` <br/><small style="color:#555;">Follow-up: ${escapeHtml(gap.suggestedFollowUp)}</small>` : ""}</li>`)}

        <h2 style="font-size:16px;margin-top:20px;">Unanswered Questions</h2>
        ${htmlList(questions, "No unanswered questions recorded.", item => `<li><strong>[${escapeHtml(item.status || "open")}]</strong> ${escapeHtml(item.question || item.topic)}${item.sourceExcerpt ? `<br/><small style="color:#555;">Source: ${escapeHtml(item.sourceExcerpt)}</small>` : ""}</li>`)}

        <h2 style="font-size:16px;margin-top:20px;">Decisions</h2>
        ${htmlList(decisions, "No finalized decisions recorded.", item => `<li>${escapeHtml(item)}</li>`)}

        <h2 style="font-size:16px;margin-top:20px;">Relevant Transcript Excerpts</h2>
        ${htmlList(excerpts, "No transcript excerpts available.", item => `<li><strong>[${escapeHtml(formatTime(item.startMs))}] ${escapeHtml(item.speakerName || "Participant")}:</strong> ${escapeHtml(item.text)}</li>`)}
      </div>
    </div>
  `.trim();

  return {
    subject: `Meeting Recap: ${title} (${roomCode})`,
    text,
    html
  };
};

const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeRecipients=(to)=>{
  const rawList=Array.isArray(to)?to:String(to||"").split(",");
  const seen=new Set();
  const recipients=[];
  for(const item of rawList){
    const cleaned=String(item||"").trim().toLowerCase();
    if(!cleaned) continue;
    if(!EMAIL_RE.test(cleaned)){
      const error=new Error(`Invalid recipient email address: ${cleaned}`);
      error.code="INVALID_RECIPIENT_EMAIL";
      throw error;
    }
    if(!seen.has(cleaned)){
      seen.add(cleaned);
      recipients.push(cleaned);
    }
  }
  return recipients;
};

const sendRecapEmail=async({to,meeting,user,recap})=>{
  const doc=buildRecapDocument({meeting,user,recap});
  const recipients=normalizeRecipients(to || user?.googleAuth?.email || "");
  if(!recipients.length){
    const error=new Error("A valid recipient email address is required for this account");
    error.code="INVALID_RECIPIENT_EMAIL";
    throw error;
  }
  const toHeader=recipients.join(", ");
  if(googleGmail.userHasGoogleGmail(user)){
    const sent=await googleGmail.sendViaGmailApi({
      user,
      to:toHeader,
      subject:doc.subject,
      text:doc.text,
      html:doc.html
    });
    return {messageId:sent.messageId,to:toHeader,recipients,subject:doc.subject,provider:"gmail-api",from:sent.from};
  }
  if(!mailConfigured()){
    const error=new Error("SMTP (Nodemailer) or Google account (gmail.send) is not configured in backend/.env.");
    error.code="MAIL_NOT_CONFIGURED";
    throw error;
  }
  const cfg = getMailConfig();
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass }
  });
  const info=await transporter.sendMail({
    from:cfg.from,
    to:toHeader,
    subject:doc.subject,
    text:doc.text,
    html:doc.html
  });
  return {messageId:info.messageId,to:toHeader,recipients,subject:doc.subject,provider:"smtp",from:cfg.from};
};

module.exports={getMailConfig,mailConfigured,buildRecapDocument,normalizeRecipients,sendRecapEmail};
