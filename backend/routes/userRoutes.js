const express=require("express");
const {login,register}=require("../controllers/userController");
const router=express.Router();

router.post("/login",login);
router.post("/register",register);
/*router.post("/add_to_activity");
router.get("/get_all_activity");*/

module.exports=router;