export function startAppServerAfterBrowser(browser, { startAppServer, onFailure }) {
  let settled = false;
  browser.on('error', (error) => {
    if (settled) return;
    settled = true;
    onFailure(error);
  });
  browser.on('close', (code) => {
    if (settled) return;
    settled = true;
    if (code === 0) startAppServer();
    else onFailure(new Error(`internalbrowser returned ${code ?? 'signal'}`));
  });
}
