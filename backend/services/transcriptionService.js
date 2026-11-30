const normalizeSegments=({segments,speakerName="Participant",language="en"})=>{
  if(Array.isArray(segments)){
    return segments.map((segment,index)=>({
      speakerName:segment.speakerName||segment.speaker||speakerName,
      text:String(segment.text||segment.content||"").trim(),
      originalLanguage:segment.language||language,
      startMs:Number(segment.startMs??index*1000),
      endMs:Number(segment.endMs??(segment.startMs??index*1000)+1000)
    })).filter(segment=>segment.text);
  }
  if(typeof segments==="string"&&segments.trim()){
    return [{speakerName,text:segments.trim(),originalLanguage:language,startMs:0,endMs:0}];
  }
  return [];
};

const providerError=async(response,provider)=>{
  const detail=(await response.text()).slice(0,500);
  throw new Error(`${provider} returned ${response.status}${detail?`: ${detail}`:""}`);
};

const transcribeWithGemini=async({audioBuffer,mimeType,language,speakerName,apiKey,model})=>{
  const headers={"x-goog-api-key":apiKey};
  let uploadedFileName;
  try{
    const uploadStart=await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files",{
      method:"POST",
      headers:{
        ...headers,
        "X-Goog-Upload-Protocol":"resumable",
        "X-Goog-Upload-Command":"start",
        "X-Goog-Upload-Header-Content-Length":String(audioBuffer.length),
        "X-Goog-Upload-Header-Content-Type":mimeType,
        "Content-Type":"application/json"
      },
      body:JSON.stringify({file:{display_name:`meeting-audio-${Date.now()}`}})
    });
    if(!uploadStart.ok) await providerError(uploadStart,"Gemini file upload");
    const uploadUrl=uploadStart.headers.get("x-goog-upload-url");
    if(!uploadUrl) throw new Error("Gemini did not return an audio upload URL");

    const upload=await fetch(uploadUrl,{
      method:"POST",
      headers:{
        ...headers,
        "X-Goog-Upload-Offset":"0",
        "X-Goog-Upload-Command":"upload, finalize",
        "Content-Length":String(audioBuffer.length),
        "Content-Type":mimeType
      },
      body:audioBuffer
    });
    if(!upload.ok) await providerError(upload,"Gemini audio upload");
    const uploadResult=await upload.json();
    const file=uploadResult.file||uploadResult;
    if(!file.uri) throw new Error("Gemini did not return the uploaded audio file URI");
    uploadedFileName=file.name||new URL(file.uri).pathname.split("/").filter(Boolean).slice(-2).join("/");
    if(!uploadedFileName) throw new Error("Gemini did not return the uploaded audio file name; temporary audio cleanup cannot be verified");

    const modelName=model.replace(/^models\//,"");
    const transcription=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
      method:"POST",
      headers:{...headers,"Content-Type":"application/json","Api-Revision":"2026-05-20"},
      body:JSON.stringify({
        model:modelName,
        input:[
          {type:"text",text:"Transcribe the provided audio verbatim. Return only the spoken words, without commentary."},
          {type:"audio",uri:file.uri,mime_type:file.mime_type||file.mimeType||mimeType}
        ]
      })
    });
    if(!transcription.ok) await providerError(transcription,"Gemini transcription");
    const result=await transcription.json();
    const text=result.output_text||result.output?.flatMap(item=>(item.content||[]).filter(part=>part.type==="text").map(part=>part.text)).join("\n")||"";
    return normalizeSegments({segments:text,speakerName,language});
  }finally{
    if(uploadedFileName){
      const fileId=uploadedFileName.split("/").pop();
      const deleted=await fetch(`https://generativelanguage.googleapis.com/v1beta/files/${encodeURIComponent(fileId)}`,{
        method:"DELETE",
        headers
      });
      if(!deleted.ok){
        const detail=(await deleted.text()).slice(0,500);
        throw new Error(`Gemini temporary audio cleanup failed with ${deleted.status}${detail?`: ${detail}`:""}`);
      }
    }
  }
};

const transcribeAudio=async({audioBuffer,mimeType="audio/webm",language="auto",speakerName="Participant"})=>{
  const baseUrl=(process.env.AI_API_BASE_URL||"").replace(/\/$/,"");
  const apiKey=process.env.AI_API_KEY;
  const transcriptionUrl=process.env.SPEECH_TO_TEXT_URL;
  const model=process.env.AI_TRANSCRIPTION_MODEL||"gemini-3.5-transcribe";
  if(!Buffer.isBuffer(audioBuffer)||!audioBuffer.length){
    const error=new Error("Audio bytes are required for transcription");
    error.code="INVALID_AUDIO";
    throw error;
  }
  if(!apiKey&&!transcriptionUrl){
    const error=new Error("Configure AI_API_KEY or SPEECH_TO_TEXT_URL for transcription");
    error.code="TRANSCRIPTION_NOT_CONFIGURED";
    throw error;
  }
  if(transcriptionUrl){
    const response=await fetch(transcriptionUrl,{
      method:"POST",
      headers:{Authorization:apiKey?`Bearer ${apiKey}`:"","Content-Type":mimeType},
      body:audioBuffer
    });
    if(!response.ok) await providerError(response,"Transcription provider");
    const data=await response.json();
    return normalizeSegments({segments:data.segments||data.text||"",speakerName,language:data.language||language});
  }
  if(baseUrl.includes("generativelanguage.googleapis.com")){
    return transcribeWithGemini({audioBuffer,mimeType:mimeType.split(";")[0],language,speakerName,apiKey,model});
  }

  const form=new FormData();
  form.append("file",new Blob([audioBuffer],{type:mimeType}),"meeting-audio.webm");
  form.append("model",model);
  form.append("response_format","verbose_json");
  if(language&&language!=="auto") form.append("language",language);
  const response=await fetch(`${baseUrl}/audio/transcriptions`,{
    method:"POST",
    headers:{Authorization:`Bearer ${apiKey}`},
    body:form
  });
  if(!response.ok) await providerError(response,"Transcription provider");
  const data=await response.json();
  return normalizeSegments({segments:data.segments||data.text||"",speakerName,language:data.language||language});
};

module.exports={normalizeSegments,transcribeAudio};
