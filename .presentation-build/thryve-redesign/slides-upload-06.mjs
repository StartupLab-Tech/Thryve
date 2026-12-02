const task=await taskSpace(2);const page=task.page('p1');
await page.waitForURL(/presentation\/d\//,{timeout:30000});
console.log({url:await page.url()});
console.log(await page.snapshot());
