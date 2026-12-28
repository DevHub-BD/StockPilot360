import { Router } from "express";
import { acceptInvite, getInvite } from "../controllers/invite.controller";

const router = Router();

router.get("/:token", getInvite);
router.post("/:token/accept", acceptInvite);

export default router;
