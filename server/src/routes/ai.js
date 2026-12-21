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
router.get('/memories', aiController.listMemories);
router.post('/memories', aiController.createMemory);
router.delete('/memories/:id', aiController.removeMemory);
router.get('/productivity-twin', aiController.productivityTwin);
router.post('/auto-replan', aiController.autoReplan);
router.post('/apply-replan', aiController.applyReplan);
router.post('/multi-agent-plan', aiController.multiAgentPlan);
router.post('/autonomous-run', aiController.autonomousRun);
router.get('/predictive-briefing', aiController.predictiveBriefing);
router.post('/feedback', aiController.submitFeedback);
router.get('/feedback/stats', aiController.feedbackStats);
router.post('/simulate-goal', aiController.simulateGoal);
router.get('/chief-of-staff', aiController.chiefOfStaff);

module.exports = router;
module.exports.setIo = aiController.setIo;
