import { useEffect } from 'react';
import { developersLocation, developersSiteUrl } from '../helpers/developersHost';

const DevelopersRedirect = () => {
  useEffect(() => {
    developersLocation.replace(developersSiteUrl());
  }, []);
  return null;
};

export default DevelopersRedirect;
