const task=await taskSpace(2); const page=task.page('p1');
await page.waitForSelector('loc=css:input[aria-label="Rename"]',{state:'visible',timeout:20000});
console.log({url:await page.url()});
console.log((await page.snapshot()).slice(0,2300));
