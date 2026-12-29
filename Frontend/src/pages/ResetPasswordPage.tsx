import React, { useEffect } from 'react';

const ResetPasswordPage = () => {
  useEffect(() => {
    const { protocol, hostname } = window.location;
    let targetHost = hostname;
    let portSuffix = '';
    
    // Parse tenant from subdomain if present (e.g. company.scalozflowtest.scaloz.com or company.localhost)
    let tenantSubdomain = '';
    const parts = hostname.split('.');
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      portSuffix = ':3001';
      if (parts.length > 1 && parts[0] !== 'localhost' && parts[0] !== '127') {
        tenantSubdomain = parts[0];
      }
      if (tenantSubdomain) {
        targetHost = `${tenantSubdomain}.localhost`;
      }
    } else {
      targetHost = hostname.replace(/scalozflow(test)?/gi, 'workspacetest').replace(/workspace(test)?/gi, 'workspacetest');
      if (!targetHost.includes('workspacetest.')) {
        targetHost = 'workspacetest.scaloz.com';
      }
    }
    
    window.location.replace(`${protocol}//${targetHost}${portSuffix}/`);
  }, []);

  return null;
};

export default ResetPasswordPage;
