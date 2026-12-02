const task=await taskSpace(2);const page=task.page('p1');
await page.click('loc=role:button[name="Open file picker"]');
await page.waitForSelector('loc=role:tab[name="Upload"]',{state:'visible',timeout:15000});
await page.click('loc=role:tab[name="Upload"]');
console.log(await page.snapshot());
