const getAiConfig=()=>{
  const baseUrl=(process.env.AI_API_BASE_URL || "").replace(/\/$/, "");
  const apiKey=process.env.AI_API_KEY;
  const chatModel=process.env.AI_CHAT_MODEL || "gpt-4o-mini";
  const embeddingModel=process.env.AI_EMBEDDING_MODEL || "text-embedding-3-small";
  return {baseUrl,apiKey,chatModel,embeddingModel};
};

const aiAvailable=()=>Boolean(getAiConfig().baseUrl && getAiConfig().apiKey);

const chatCompletion=async(messages,options={})=>{
  const {baseUrl,apiKey,chatModel}=getAiConfig();
  if(!baseUrl || !apiKey){
    const error=new Error("AI API is not configured");
    error.code="AI_NOT_CONFIGURED";
    throw error;
  }
  const response=await fetch(`${baseUrl}/chat/completions`,{
    method:"POST",
    headers:{Authorization:`Bearer ${apiKey}`, "Content-Type":"application/json"},
    body:JSON.stringify({model:options.model || chatModel,messages,temperature:options.temperature ?? 0.2})
  });
  if(!response.ok){
    throw new Error(`AI provider returned ${response.status}`);
  }
  const data=await response.json();
  return data.choices?.[0]?.message?.content || "";
};

const generateEmbedding=async(text)=>{
  const {baseUrl,apiKey,embeddingModel}=getAiConfig();
  if(!baseUrl || !apiKey){
    return null;
  }
  const response=await fetch(`${baseUrl}/embeddings`,{
    method:"POST",
    headers:{Authorization:`Bearer ${apiKey}`, "Content-Type":"application/json"},
    body:JSON.stringify({model:embeddingModel,input:text})
  });
  if(!response.ok) return null;
  const data=await response.json();
  return data.data?.[0]?.embedding || null;
};

module.exports={aiAvailable,chatCompletion,generateEmbedding,getAiConfig};
