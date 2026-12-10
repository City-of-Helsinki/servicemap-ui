import styled from '@emotion/styled';
import { Link, Typography } from '@mui/material';
import PropTypes from 'prop-types';
import ReactMarkdown from 'react-markdown';
import { useSelector } from 'react-redux';
import remarkGfm from 'remark-gfm';

import { selectNavigator } from '../../redux/selectors/general';
import { getLocale } from '../../redux/selectors/user';
import { generatePath } from '../../utils/path';

// Links starting with a single slash point to internal pages, e.g. /cookies
const MarkdownLink = ({ href, children }) => {
  const navigator = useSelector(selectNavigator);
  const locale = useSelector(getLocale);
  const isInternal = /^\/[a-z]/i.test(href || '');
  const page = isInternal ? href.slice(1) : null;
  const internalPath = page ? generatePath(page, locale) : null;

  if (internalPath) {
    return (
      <Link
        href={internalPath}
        onClick={(event) => {
          event.preventDefault();

          if (navigator) {
            navigator.push(page);
          }
        }}
      >
        <Typography variant="string">{children}</Typography>
      </Link>
    );
  }
  return (
    <Link target="_blank" href={href}>
      <Typography variant="string">{children}</Typography>
    </Link>
  );
};

MarkdownLink.propTypes = {
  href: PropTypes.string,
  children: PropTypes.node,
};

// Custom components for react-markdown
const markdownComponents = {
  h1: ({ children }) => (
    <Typography component="h3" variant="body2">
      {children}
    </Typography>
  ),
  h2: ({ children }) => (
    <Typography component="h3" variant="body2">
      {children}
    </Typography>
  ),
  h3: ({ children }) => (
    <Typography component="h4" variant="body2">
      {children}
    </Typography>
  ),
  p: ({ children }) => <StyledText variant="body2">{children}</StyledText>,
  ul: ({ children }) => <ul>{children}</ul>,
  ol: ({ children }) => <ol>{children}</ol>,
  li: ({ children }) => (
    <li>
      <Typography variant="body2">{children}</Typography>
    </li>
  ),
  a: MarkdownLink,
};

const MarkdownRenderer = ({ markdown }) => {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
      {markdown}
    </ReactMarkdown>
  );
};

const StyledText = styled(Typography)(({ theme }) => ({
  padding: theme.spacing(2),
  paddingTop: theme.spacing(1),
  paddingBottom: theme.spacing(1),
}));

MarkdownRenderer.propTypes = {
  markdown: PropTypes.string.isRequired,
};

export default MarkdownRenderer;
