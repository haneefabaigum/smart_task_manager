const express = require('express');
const authenticate = require('../middleware/auth');
const { aiRateLimiter } = require('../middleware/rateLimiter');
const aiController = require('../controllers/ai.controller');

const router = express.Router();

router.use(authenticate);
router.use(aiRateLimiter);

router.post('/generate-tasks', aiController.generateTasks);
router.post('/save-generated-tasks', aiController.saveGeneratedTasks);
router.post('/breakdown-task', aiController.breakdownTask);
router.post('/save-breakdown', aiController.saveBreakdown);
router.post('/prioritize-tasks', aiController.prioritizeTasks);
router.post('/generate-schedule', aiController.generateSchedule);
router.post('/save-schedule', aiController.saveSchedule);
router.get('/schedule', aiController.getSchedule);
router.post('/assistant', aiController.assistantChat);
router.get('/assistant/history', aiController.getAssistantHistory);
router.get('/productivity-insights', aiController.productivityInsights);
router.get('/deadline-risks', aiController.deadlineRisks);

module.exports = router;
module.exports.setIo = aiController.setIo;
