const task=await taskSpace(2);const page=task.page('p1');
const chooserPromise=page.waitForFileChooser({timeout:10000});
await page.click('@53');
const chooser=await chooserPromise;
await chooser.setFiles('C:/Users/Rovick/Desktop/Thryve/presentation-output/Thryve_Presentation_Design_System.pptx');
console.log(await page.snapshot());
console.log(await task.tabs());
