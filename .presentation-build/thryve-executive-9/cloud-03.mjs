const task=await taskSpace(2); const page=task.page('p1');
const chooserPromise=page.waitForFileChooser({timeout:10000});
await page.click('@79');
await(await chooserPromise).setFiles('C:/Users/Rovick/Desktop/Thryve/presentation-output/Thryve_Executive_Overview_9_Slides.pptx');
await page.waitForURL(/presentation\/d\//,{timeout:30000});
console.log({url:await page.url()});
console.log((await page.snapshot()).slice(0,1600));
