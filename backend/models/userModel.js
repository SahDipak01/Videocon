const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  username: {
    type: String,
    required: true,
    unique: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true
  },
  token: {
    type: String
  },
  googleAuth:{
    email:{type:String,trim:true,lowercase:true},
    encryptedAccessToken:String,
    encryptedRefreshToken:String,
    expiresAt:Date,
    scope:String,
    connectedAt:Date
  },
  googleOAuthState:{
    nonce:String,
    returnHash:String,
    expiresAt:Date
  }
})

module.exports = mongoose.model("User", userSchema);