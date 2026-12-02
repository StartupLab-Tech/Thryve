const task=await taskSpace(2);const page=task.page('p1');
await page.waitForSelector('loc=css:input[aria-label="Rename"]',{state:'visible',timeout:20000});
console.log({url:await page.url(),title:await page.title()});
console.log((await page.snapshot()).slice(0,3600));
