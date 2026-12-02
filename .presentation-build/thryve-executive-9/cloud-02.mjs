const task=await taskSpace(2); const page=(await task.pages())[0];
await page.goto('https://slides.google.com/');
await page.click('loc=role:button[name="Open file picker"]');
await page.waitForSelector('loc=role:tab[name="Upload"]',{state:'visible',timeout:15000});
await page.click('loc=role:tab[name="Upload"]');
console.log(await page.snapshot());
