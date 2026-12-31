import { Link } from 'react-router';

export function SkipLink() {
  return (
    <Link
      className="skip-link"
      to="#content"
      onClick={() => {
        requestAnimationFrame(() => {
          document.getElementById('content')?.focus();
        });
      }}
    >
      跳到正文
    </Link>
  );
}
