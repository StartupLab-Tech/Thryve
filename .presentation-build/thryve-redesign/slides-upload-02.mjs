const task=await taskSpace(2);const page=task.page('p1');
await page.click('loc=role:button[name="Open file picker"]');
console.log(await page.snapshot());
