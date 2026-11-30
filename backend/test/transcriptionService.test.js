const test=require("node:test");
const assert=require("node:assert/strict");
const {transcribeAudio}=require("../services/transcriptionService");

const withGeminiEnvironment=async(fetchMock,run)=>{
  const keys=["AI_API_BASE_URL","AI_API_KEY","AI_TRANSCRIPTION_MODEL","SPEECH_TO_TEXT_URL"];
  const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  const previousFetch=global.fetch;
  process.env.AI_API_BASE_URL="https://generativelanguage.googleapis.com/v1beta/openai/";
  process.env.AI_API_KEY="test-key";
  process.env.AI_TRANSCRIPTION_MODEL="gemini-3.5-transcribe";
  delete process.env.SPEECH_TO_TEXT_URL;
  global.fetch=fetchMock;
  try{
    return await run();
  }finally{
    global.fetch=previousFetch;
    for(const key of keys){
      if(previous[key]===undefined) delete process.env[key];
      else process.env[key]=previous[key];
    }
  }
};

const geminiFetch=(interactionResponse,deleteResponse=new Response(null,{status:204}))=>{
  const requests=[];
  const fetchMock=async(url,options={})=>{
    requests.push({url:String(url),options});
    if(String(url).endsWith("/upload/v1beta/files")){
      return new Response(null,{status:200,headers:{"x-goog-upload-url":"https://upload.example/audio"}});
    }
    if(String(url)==="https://upload.example/audio"){
      return Response.json({file:{name:"files/audio-123",uri:"https://generativelanguage.googleapis.com/v1beta/files/audio-123",mime_type:"audio/webm"}});
    }
    if(String(url).endsWith("/v1beta/interactions")) return Response.json(interactionResponse);
    if(String(url).endsWith("/v1beta/files/audio-123")) return deleteResponse;
    throw new Error(`Unexpected Gemini request: ${url}`);
  };
  return {fetchMock,requests};
};

test("transcribes uploaded audio using Gemini and deletes the temporary file",async()=>{
  const {fetchMock,requests}=geminiFetch({output_text:"We should ship it Friday."});
  const segments=await withGeminiEnvironment(fetchMock,()=>transcribeAudio({
    audioBuffer:Buffer.from("audio bytes"),
    mimeType:"audio/webm;codecs=opus",
    language:"auto",
    speakerName:"Rahul"
  }));

  assert.equal(segments[0].text,"We should ship it Friday.");
  assert.equal(segments[0].speakerName,"Rahul");
  assert.equal(requests.length,4);
  const requestBody=JSON.parse(requests[2].options.body);
  assert.equal(requestBody.model,"gemini-3.5-transcribe");
  assert.equal(requestBody.input[1].type,"audio");
  assert.equal(requestBody.input[1].uri,"https://generativelanguage.googleapis.com/v1beta/files/audio-123");
  assert.equal(requestBody.input[1].mime_type,"audio/webm");
  assert.equal(requests[0].options.headers["X-Goog-Upload-Header-Content-Type"],"audio/webm");
  assert.equal(requests[2].options.headers["Api-Revision"],"2026-05-20");
  assert.equal(requests[3].options.method,"DELETE");
});

test("returns an empty result for a silent chunk and still deletes its temporary file",async()=>{
  const {fetchMock,requests}=geminiFetch({output_text:""});
  const segments=await withGeminiEnvironment(fetchMock,()=>transcribeAudio({audioBuffer:Buffer.from("silence")}));

  assert.deepEqual(segments,[]);
  assert.equal(requests.length,4);
});

test("reports a failed Gemini temporary-file deletion",async()=>{
  const {fetchMock}=geminiFetch(
    {output_text:"Transcribed text."},
    new Response("Permission denied",{status:403})
  );

  await assert.rejects(
    withGeminiEnvironment(fetchMock,()=>transcribeAudio({audioBuffer:Buffer.from("audio bytes")})),
    /temporary audio cleanup failed with 403/
  );
});
