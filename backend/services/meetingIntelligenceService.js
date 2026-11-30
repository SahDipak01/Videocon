const {aiAvailable,chatCompletion,generateEmbedding}=require("./aiProviderService");
const TranscriptSegment=require("../models/transcriptSegmentModel");

const extractionPrompt="Extract actionable tasks, unresolved questions, and incomplete decisions. Return JSON with tasks (title, assigneeName, deadline, priority, project, sourceExcerpt, needsConfirmation), gaps (type, topic, originalQuestion, suggestedFollowUp, sourceExcerpt), and decisions (array). Do not invent facts.";

const extractJson=(text)=>{
  try{
    const start=text.indexOf("{");
    const end=text.lastIndexOf("}");
    return start>=0 ? JSON.parse(text.slice(start,end+1)) : null;
  }catch{
    return null;
  }
};

const extractLocally=(segments)=>{
  const tasks=[];
  const gaps=[];
  const decisions=[];
  for(const segment of segments){
    const text=segment.text.trim();
    if(/\b(will|shall|can|needs to|must)\b/i.test(text) && /\b(by|before|tomorrow|today|monday|tuesday|wednesday|thursday|friday|week)\b/i.test(text)){
      const assigneeMatch=text.match(/^([A-Z][a-z]+(?:\s[A-Z][a-z]+)*)\b/);
      tasks.push({title:text.replace(/^([A-Z][a-z]+(?:\s[A-Z][a-z]+)*)\s+(will|shall|can)\s*/i,""),assigneeName:assigneeMatch?.[1] || "",deadline:null,priority:"medium",project:"",sourceExcerpt:text,needsConfirmation:!assigneeMatch});
    }
    if(text.includes("?")){
      gaps.push({type:"unanswered-question",topic:text.slice(0,100),originalQuestion:text,suggestedFollowUp:"Confirm the answer or assign a follow-up owner.",sourceExcerpt:text});
    }
  }
  return {tasks,gaps,decisions,extractedBy:"heuristic"};
};

const analyzeTranscript=async({meetingId,transcriptId,segments})=>{
  if(aiAvailable()){
    try{
      const stored=await TranscriptSegment.find({meetingId,transcriptId}).lean();
      const result=await chatCompletion([
        {role:"system",content:extractionPrompt},
        {role:"user",content:stored.map(segment=>`${segment.speakerName}: ${segment.text}`).join("\n")}
      ],{temperature:0.1});
      const parsed=extractJson(result);
      if(parsed){
        return {...parsed,extractedBy:"ai"};
      }
    }catch(error){
      // Keep the pipeline usable and report the local fallback rather than fabricating provider success.
    }
  }
  return extractLocally(segments);
};

const translateText=async(text,targetLanguage,sourceLanguage="auto")=>{
  if(!aiAvailable()){
    const error=new Error("AI translation is not configured");
    error.code="AI_NOT_CONFIGURED";
    throw error;
  }
  return chatCompletion([
    {role:"system",content:`Translate accurately. Preserve names and technical terms. Source language: ${sourceLanguage}. Target language: ${targetLanguage}. Return only the translated text.`},
    {role:"user",content:text}
  ],{temperature:0});
};

const createSegments=async({meetingId,transcriptId,segments})=>{
  const created=[];
  for(let index=0;index<segments.length;index++){
    const segment=segments[index];
    const embedding=await generateEmbedding(segment.text);
    created.push(await TranscriptSegment.create({...segment,meetingId,transcriptId,embedding:embedding||[],startMs:segment.startMs ?? index*1000,endMs:segment.endMs ?? (segment.startMs??index*1000)+1000}));
  }
  return created;
};

module.exports={analyzeTranscript,translateText,createSegments};
