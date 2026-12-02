const spaces=await listTaskSpaces();const entry=spaces.find(s=>s.id===2);
const task=entry?(entry.ownership==='user'?await claimTaskSpace(2):await taskSpace(2)):await taskSpace('Upload executive Thryve presentation');
const page=(await task.pages())[0]??await task.adopt((await task.tabs())[0].page);
await page.goto('https://slides.google.com/');
console.log({spaceId:task.spaceId,page:page.label});console.log(await page.snapshot());
