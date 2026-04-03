export default function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="mt-12 border-t border-[var(--line)] px-4 pb-5 pt-5 text-[var(--sea-ink-soft)]">
      <div className="page-wrap text-center text-sm sm:text-left">
        <p className="m-0">&copy; {year} DVM</p>
      </div>
    </footer>
  )
}
