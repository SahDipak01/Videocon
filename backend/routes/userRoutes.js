const express=require("express");
const {login,register,updateEmail,getGoogleStatus,getGoogleAuthUrl,handleGoogleCallback,disconnectGoogle}=require("../controllers/userController");
const {requireAuth}=require("../middleware/authMiddleware");
const router=express.Router();

router.post("/login", login);
router.post("/register", register);
router.patch("/email", requireAuth, updateEmail);
router.get("/google/status",requireAuth,getGoogleStatus);
router.get("/google/auth-url",requireAuth,getGoogleAuthUrl);
router.get("/google/callback",handleGoogleCallback);
router.delete("/google/disconnect",requireAuth,disconnectGoogle);

module.exports = router;