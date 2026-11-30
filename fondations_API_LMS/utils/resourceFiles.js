const path = require("path");

const getUploadDirectory = () => path.resolve(process.cwd(), "uploads");

const isUploadReference = (url) =>
  typeof url === "string" && /^uploads[\\/]/i.test(url);

const getUploadedResourcePath = (url) => {
  if (!isUploadReference(url)) return null;

  const segments = url.replace(/\\/g, "/").split("/");
  if (
    segments.length !== 2 ||
    segments[0].toLowerCase() !== "uploads" ||
    !segments[1] ||
    segments[1] === "." ||
    segments[1] === ".."
  ) {
    return null;
  }

  const uploadDirectory = getUploadDirectory();
  const filePath = path.resolve(uploadDirectory, segments[1]);
  const relativePath = path.relative(uploadDirectory, filePath);

  if (
    !relativePath ||
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    return null;
  }

  return filePath;
};

const serializeResource = (resource) => {
  const data =
    typeof resource.toObject === "function"
      ? resource.toObject()
      : { ...resource };
  const isLocalPath =
    typeof data.url === "string" && !/^https?:\/\//i.test(data.url);
  const fileAvailable = Boolean(getUploadedResourcePath(data.url));

  return {
    ...data,
    url: isLocalPath ? null : data.url,
    fileAvailable,
  };
};

module.exports = {
  getUploadDirectory,
  getUploadedResourcePath,
  serializeResource,
};
