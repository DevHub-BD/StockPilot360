import { Router } from "express";
import { createOrganization } from "../controllers/organization.controller";
import { authenticate } from "../middleware/auth";

const router = Router();

router.post("/", authenticate, createOrganization);

export default router;
