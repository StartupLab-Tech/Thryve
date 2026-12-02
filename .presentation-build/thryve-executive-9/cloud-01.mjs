const entry=(await listTaskSpaces()).find(s=>s.id===2);
const task=entry?(entry.ownership==='user'?await claimTaskSpace(2):await taskSpace(2)):await taskSpace('Update Thryve presentation');
const page=(await task.pages())[0]??await task.adopt((await task.tabs())[0].page);
await page.goto('https://docs.google.com/presentation/d/1drspfLjW5ZEbR5N-f81bOBCvH_EYu0xWr716bH4uqP8/edit');
console.log({spaceId:task.spaceId,page:page.label});
console.log((await page.snapshot()).slice(0,6500));
