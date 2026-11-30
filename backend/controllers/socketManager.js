const {Server}=require("socket.io");
const User=require("../models/userModel");
const Meeting=require("../models/meetingModel");
const {refreshRecordingConsent,broadcastRecordingConsent}=require("../services/meetingConsentService");

let connections={};
let messages={};

const connectToSocket=(server)=>{
  const allowedOrigins=(process.env.CORS_ORIGIN||"http://localhost:5173").split(",").map(origin=>origin.trim()).filter(Boolean);
  
  const io=new Server(server,{
    cors:{
      origin:allowedOrigins,
      methods:["GET","POST"],
      allowedHeaders:["Authorization","Content-Type"]
    }
  });

  io.use(async(socket,next)=>{
    try{
      const token=socket.handshake.auth?.token;
      if(!token) return next(new Error("Authentication required"));
      const user=await User.findOne({token}).select("_id username name");
      if(!user) return next(new Error("Invalid or expired session"));
      socket.data.user={id:user._id.toString(),username:user.username,name:user.name};
      next();
    }catch(error){
      next(new Error("Socket authentication could not be verified"));
    }
  });

  const getRoomMembers=room=>(connections[room]||[]).map(socketId=>{
    const member=io.sockets.sockets.get(socketId);
    return {
      socketId,
      displayName:member?.data.user.name||member?.data.user.username||"Participant"
    };
  });

  const removeFromRoom=async socket=>{
    const room=socket.data.meetingCode;
    if(!room||!connections[room]) return;

    connections[room]=connections[room].filter(socketId=>socketId!==socket.id);
    socket.leave(room);
    const members=getRoomMembers(room);
    io.to(room).emit("user-left",socket.id,members);
    if(!connections[room].length){
      delete connections[room];
      delete messages[room];
    }

    if(socket.data.meetingId){
      const meeting=await Meeting.findById(socket.data.meetingId);
      if(meeting){
        const now=new Date();
        for(const participant of meeting.participants){
          if(participant.userId?.toString()===socket.data.user.id&&!participant.leftAt){
            participant.leftAt=now;
            participant.attendanceMs=Math.max(0,now.getTime()-(participant.joinedAt||meeting.startedAt).getTime());
          }
        }
        refreshRecordingConsent(meeting);
        await meeting.save();
        broadcastRecordingConsent(io,meeting);
      }
    }
    socket.data.meetingCode=null;
    socket.data.meetingId=null;
  };

  io.on("connection",(socket)=>{
    socket.on("join-call",path=>{
      (async()=>{
        const room=String(path||"").trim().toUpperCase();
        const meeting=await Meeting.findOne({meetingCode:room});
        if(!meeting||!meeting.allowedUserIds.some(id=>id.toString()===socket.data.user.id)){
          socket.emit("socket-error","You do not have access to this meeting");
          return;
        }
        if(meeting.endedAt){
          socket.emit("socket-error","This meeting has ended");
          return;
        }
        if(socket.data.meetingCode===room) return;
        await removeFromRoom(socket);
        if(!connections[room]) connections[room]=[];
        connections[room].push(socket.id);
        socket.data.meetingCode=room;
        socket.data.meetingId=meeting._id.toString();
        await socket.join(room);
        const members=getRoomMembers(room);
        io.to(room).emit("user-joined",socket.id,members);
        for(const message of messages[room]||[]){
          socket.emit("chat-message",message.data,message.sender,message.socketId);
        }
      })().catch(error=>{
        socket.emit("socket-error",error.message||"Unable to join meeting room");
      });
    });

    socket.on("signal",(toId,message)=>{
      const room=socket.data.meetingCode;
      if(!room||!connections[room]?.includes(toId)){
        socket.emit("socket-error","Signaling target is not in this meeting");
        return;
      }
      io.to(toId).emit("signal",socket.id,message);
    });

    socket.on("chat-message",data=>{
      const room=socket.data.meetingCode;
      if(!room||!connections[room]?.includes(socket.id)||typeof data!=="string") return;
      const message={sender:socket.data.user.name||socket.data.user.username,data:data.slice(0,2000),socketId:socket.id};
      if(!messages[room]) messages[room]=[];
      messages[room].push(message);
      if(messages[room].length>100) messages[room].shift();
      io.to(room).emit("chat-message",message.data,message.sender,message.socketId);
    });

    socket.on("disconnect",()=>{
      removeFromRoom(socket).catch(error=>console.error("Meeting participant cleanup failed:",error.message));
    });
  })
  return io;
}

module.exports={connectToSocket};