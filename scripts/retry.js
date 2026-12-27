// Small servers sometimes drop a file when many are asked for at once. Try again before giving up.
export async function retry(load, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      return await load();
    } catch (error) {
      if (i >= tries) throw error;
      await new Promise((done) => setTimeout(done, 400 * i));
    }
  }
}
