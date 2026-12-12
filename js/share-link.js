function shareLink() {
  const h1 = document.querySelector("h1");
  const title = h1 ? h1.innerText.trim() : document.title;
  const url = window.location.href;

  if (navigator.share) {
    navigator.share({
      title: title,
      url: url
    }).catch(() => {
      // korisnik zatvorio share → ignoriši
    });
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(url)
      .then(() => {
        alert("Link kopiran ✔");
      })
      .catch(() => {
        alert("Kopiranje nije uspelo");
      });
  } else {
    alert(url);
  }
}
