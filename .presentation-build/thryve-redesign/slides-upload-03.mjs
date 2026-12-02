const task=await taskSpace(2);const page=task.page('p1');
console.log(await page.snapshot());
