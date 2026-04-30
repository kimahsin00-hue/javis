import { Router, type IRouter } from "express";
import healthRouter from "./health";
import conversationsRouter from "./conversations";
import chatRouter from "./chat";
import voiceRouter from "./voice";
import securityRouter from "./security";
import ipLookupRouter from "./ip-lookup";
import dnsRouter from "./dns";
import sslCheckRouter from "./ssl-check";
import iocRouter from "./ioc";
import shortcutsRouter from "./shortcuts";
import macrosRouter from "./macros";
import prefsRouter from "./prefs";
import quickResolveRouter from "./quick-resolve";
import labRouter from "./lab";
import newsRouter from "./news";
import filesRouter from "./files";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/conversations", conversationsRouter);
router.use("/conversations", chatRouter);
router.use("/", voiceRouter);
router.use("/security", securityRouter);
router.use("/security", ipLookupRouter);
router.use("/security", dnsRouter);
router.use("/security", sslCheckRouter);
router.use("/ioc", iocRouter);
router.use("/shortcuts", shortcutsRouter);
router.use("/macros", macrosRouter);
router.use("/prefs", prefsRouter);
router.use("/quick-resolve", quickResolveRouter);
router.use("/lab", labRouter);
router.use("/news", newsRouter);
router.use("/files", filesRouter);

export default router;
