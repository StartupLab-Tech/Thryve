const task=await taskSpace('Upload Thryve presentation to Google Slides');
const page=task.page('p1');
await page.goto('https://slides.google.com/');
console.log({spaceId:task.spaceId,page:page.label});
console.log(await page.snapshot());
