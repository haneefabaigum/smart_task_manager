import { test, expect } from '@playwright/test';

test.describe('WorkSphere AI E2E Flows', () => {
  test('Public dashboard loads and redirects unauthenticated actions to /register', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('WorkSphere AI')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Register' }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Add Task' }).click();
    await expect(page).toHaveURL(/\/register/);
  });

  test('Authenticated user can generate, review, save AI plan, and view Insights', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('token', 'mock-jwt-token');
      localStorage.setItem('user', JSON.stringify({ id: 1, username: 'haneefa', email: 'test@example.com' }));
    });

    await page.route('**/api/tasks', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ json: [] });
      } else {
        await route.fulfill({ status: 201, json: { id: 10, title: 'New Task', description: '', status: 'todo', priority: 'medium' } });
      }
    });

    await page.route('**/api/ai/generate-tasks', async (route) => {
      await route.fulfill({
        json: {
          mainTask: {
            title: 'Amazon SDE Prep',
            description: '15-day plan',
            category: 'Career',
            priority: 'high',
            estimatedMinutes: 900,
            suggestedStartDate: '2026-12-21',
            suggestedDueDate: '2027-01-05'
          },
          subtasks: [
            {
              title: 'Day 1: Leadership Principles',
              description: 'Prepare STAR stories',
              priority: 'high',
              estimatedMinutes: 120,
              suggestedStartDate: '2026-12-21',
              suggestedDueDate: '2026-12-21',
              category: 'Behavioral',
              dependsOnIndices: []
            }
          ],
          duplicateTitlesSkipped: []
        }
      });
    });

    await page.route('**/api/ai/save-generated-tasks', async (route) => {
      await route.fulfill({
        status: 201,
        json: {
          message: 'Saved "Amazon SDE Prep" with 1 subtask(s).',
          mainTask: { id: 1, title: 'Amazon SDE Prep', status: 'todo', priority: 'high' },
          subtasks: [{ id: 2, title: 'Day 1: Leadership Principles', status: 'todo', priority: 'high', parent_task_id: 1 }]
        }
      });
    });

    await page.goto('/');
    await page.getByText('AI Plan Generator').first().click();
    await page.getByPlaceholder(/Amazon SDE interview/i).fill('Create a 15 days plan for Amazon SDE interview');
    await page.getByRole('button', { name: /Generate Plan/i }).click();

    await expect(page.getByText('Review & Edit Generated Plan')).toBeVisible();
    await page.getByRole('button', { name: 'Save Plan to Board' }).click();
    await expect(page.getByText('30-Day Plan Sheet')).toBeVisible();
  });
});
